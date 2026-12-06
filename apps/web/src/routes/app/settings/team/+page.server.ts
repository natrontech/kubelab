import { fail } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm';
import { ORIGIN, PRICING } from '$app/env/private';
import { auth, leaveTeamWorkshops } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { invitation, member, organization, subscription, user } from '#lib/server/db/schema.ts';
import { layout, mailError, send } from '#lib/server/email.ts';
import { DAY, wait as limited } from '#lib/server/limit.ts';
import { plans } from '#lib/plans.ts';
import { m } from '#lib/paraglide/messages.js';

/** The first team the user runs (owner or admin). */
async function adminOrg(userId: string) {
	const [m] = await db
		.select({ id: organization.id, name: organization.name, role: member.role })
		.from(member)
		.innerJoin(organization, eq(organization.id, member.organizationId))
		.where(and(eq(member.userId, userId), inArray(member.role, ['owner', 'admin'])))
		.orderBy(asc(member.createdAt))
		.limit(1);
	return m ?? null;
}

async function team(orgId: string) {
	const now = new Date();
	const [members, invites, [sub]] = await Promise.all([
		db
			.select({
				id: member.id,
				userId: user.id,
				name: user.name,
				email: user.email,
				role: member.role
			})
			.from(member)
			.innerJoin(user, eq(user.id, member.userId))
			.where(eq(member.organizationId, orgId))
			.orderBy(asc(member.createdAt)),
		db
			.select({ id: invitation.id, email: invitation.email, expiresAt: invitation.expiresAt })
			.from(invitation)
			.where(
				and(
					eq(invitation.organizationId, orgId),
					eq(invitation.status, 'pending'),
					gt(invitation.expiresAt, now)
				)
			)
			.orderBy(asc(invitation.createdAt)),
		db
			.select({ seats: subscription.seats, status: subscription.status })
			.from(subscription)
			.where(
				and(
					eq(subscription.organizationId, orgId),
					inArray(subscription.status, ['active', 'trialing', 'past_due']),
					gt(subscription.currentPeriodEnd, now)
				)
			)
			.limit(1)
	]);
	return { members, invites, sub: sub ?? null };
}

/**
 * The team a plain member is in, and whether its own plan covers them: a seat goes to the
 * earliest members (planFor). Another team the user runs does not count here.
 */
async function memberOf(userId: string) {
	const [m] = await db
		.select({
			id: organization.id,
			name: organization.name,
			covered: sql<boolean>`exists (select 1 from ${subscription} s
				where s.organization_id = ${member.organizationId} and s.plan = 'team'
				and s.status in ('active', 'trialing', 'past_due')
				and s.current_period_end > now()
				and (select count(*) from ${member} o where o.organization_id = ${member.organizationId}
					and (o.created_at, o.id) <= (${member.createdAt}, ${member.id})) <= s.seats)`
		})
		.from(member)
		.innerJoin(organization, eq(organization.id, member.organizationId))
		.where(and(eq(member.userId, userId), eq(member.role, 'member')))
		.orderBy(asc(member.createdAt), asc(member.id))
		.limit(1);
	return m ?? null;
}

export const load = async ({ locals }) => {
	const org = await adminOrg(locals.user!.id);
	return {
		org,
		// A team of one's own (even an empty one from an abandoned checkout) does not
		// hide the team one is a member of.
		membership: await memberOf(locals.user!.id),
		me: locals.user!.id,
		minSeats: plans.team.minSeats ?? 1,
		price: PRICING.team ?? null,
		...(org ? await team(org.id) : { members: [], invites: [], sub: null })
	};
};

export const actions = {
	invite: async ({ request, locals }) => {
		const u = locals.user!;
		const email = String((await request.formData()).get('email') ?? '')
			.trim()
			.toLowerCase();
		const org = await adminOrg(u.id);
		if (!org)
			return fail(403, { invite: { email, error: 'You do not run a team.', sent: '' } });
		if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
			return fail(400, {
				invite: { email, error: 'Enter a valid email address.', sent: '' }
			});
		const t = await team(org.id);
		if (!t.sub)
			return fail(409, {
				invite: { email, error: 'Start a team plan before you invite.', sent: '' }
			});
		if (t.members.length + t.invites.length >= t.sub.seats)
			return fail(409, {
				invite: { email, error: 'All seats are taken. Add seats first.', sent: '' }
			});
		// Withdrawing frees the seat again: without a cap, invite and withdraw would send
		// KubeLab mails to any address in a loop. Twice the paid seats a day fills any team.
		const w = limited(`invite:${org.id}`, Math.max(20, 2 * t.sub.seats), DAY);
		if (w)
			return fail(429, {
				invite: {
					email,
					error: `Too many invites today. Try again in ${w} minutes.`,
					sent: ''
				}
			});

		// In the invitee's language if they have an account (ADR 0013), else the inviter's.
		// Before the invite: a failed lookup must not leave an invite without a mail.
		const [known] = await db
			.select({ locale: user.locale })
			.from(user)
			.where(eq(user.email, email));
		const locale = (known ? known.locale : u.locale) === 'de' ? 'de' : 'en';
		// Names are free text: a line break would add a paragraph to a mail from our domain.
		const flat = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 80);
		const names = { inviter: flat(u.name), team: flat(org.name) };

		let inv;
		try {
			inv = await auth.api.createInvitation({
				body: { email, role: 'member', organizationId: org.id },
				headers: request.headers
			});
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			const known = [
				'USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION',
				'USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION'
			];
			return fail(400, {
				invite: {
					email,
					error: known.includes(e.body?.code ?? '')
						? 'This person is already in the team or already invited.'
						: 'The invite could not be created. Try again.',
					sent: ''
				}
			});
		}
		// ponytail: we send the mail here; auth.ts has no sendInvitationEmail hook.
		const url = `${ORIGIN}/app/team/accept/${inv.id}`;
		try {
			await send({
				to: email,
				subject: m.mail_invite_subject(names, { locale }),
				text: m.mail_invite_text({ ...names, url }, { locale }),
				html: layout(
					m.mail_invite_title(names, { locale }),
					m.mail_invite_body(names, { locale }),
					{ label: m.mail_invite_button({}, { locale }), url },
					{ locale }
				)
			});
		} catch (e) {
			// Without the mail the invite only holds a seat: take it back so a retry works.
			console.error('team invite: mail failed', mailError(e));
			await auth.api
				.cancelInvitation({ body: { invitationId: inv.id }, headers: request.headers })
				// The owner can still withdraw it from the list.
				.catch((c) => console.error('team invite: cancel failed', (c as Error)?.name));
			return fail(502, {
				invite: {
					email,
					error: 'The invite mail could not be sent. Try again in a minute.',
					sent: ''
				}
			});
		}
		return { invite: { email: '', error: '', sent: email } };
	},

	cancel: async ({ request }) => {
		const invitationId = String((await request.formData()).get('id') ?? '');
		try {
			await auth.api.cancelInvitation({ body: { invitationId }, headers: request.headers });
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, { list: { error: 'The invite could not be withdrawn.', done: '' } });
		}
		return { list: { error: '', done: 'Invite withdrawn.' } };
	},

	leave: async ({ request, locals }) => {
		const u = locals.user!;
		const m = await memberOf(u.id);
		if (!m) return fail(400, { leave: { error: 'You are not a member of a team.' } });
		await leaveTeamWorkshops(u.id, m.id);
		try {
			await auth.api.leaveOrganization({
				body: { organizationId: m.id },
				headers: request.headers
			});
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, { leave: { error: 'You could not leave the team. Try again.' } });
		}
		return { leave: { error: '' } };
	},

	remove: async ({ request, locals }) => {
		const memberId = String((await request.formData()).get('id') ?? '');
		const org = await adminOrg(locals.user!.id);
		if (!org) return fail(403, { list: { error: 'You do not run a team.', done: '' } });
		try {
			await auth.api.removeMember({
				body: { memberIdOrEmail: memberId, organizationId: org.id },
				headers: request.headers
			});
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, { list: { error: 'This member could not be removed.', done: '' } });
		}
		return { list: { error: '', done: 'Member removed. Their seat is free.' } };
	}
};
