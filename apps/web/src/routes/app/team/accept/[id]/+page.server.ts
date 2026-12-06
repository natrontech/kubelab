import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, count, eq, gt, inArray } from 'drizzle-orm';
import { auth } from '#lib/server/auth.ts';
import { currentSub } from '#lib/server/billing.ts';
import { db } from '#lib/server/db/index.ts';
import { invitation, member, organization, subscription } from '#lib/server/db/schema.ts';

export const load = async ({ params, locals }) => {
	const [i] = await db
		.select({
			email: invitation.email,
			status: invitation.status,
			expiresAt: invitation.expiresAt,
			org: invitation.organizationId,
			team: organization.name
		})
		.from(invitation)
		.innerJoin(organization, eq(organization.id, invitation.organizationId))
		.where(eq(invitation.id, params.id));
	const open = !!i && i.status === 'pending' && i.expiresAt > new Date();
	// Members beyond the seats join without the plan (planFor): say so before they accept.
	// Only to the invited address: the team's plan is not the business of another account.
	let seat = false;
	if (open && i.email.toLowerCase() === locals.user!.email.toLowerCase()) {
		const [[sub], [members]] = await Promise.all([
			db
				.select({ seats: subscription.seats })
				.from(subscription)
				.where(
					and(
						eq(subscription.organizationId, i.org),
						eq(subscription.plan, 'team'),
						inArray(subscription.status, ['active', 'trialing', 'past_due']),
						gt(subscription.currentPeriodEnd, new Date())
					)
				),
			db.select({ n: count() }).from(member).where(eq(member.organizationId, i.org))
		]);
		seat = !!sub && members.n < sub.seats;
	}
	// Joining does not end a Pro the invitee pays for: say so before they accept.
	const own = seat ? await currentSub(locals.user!.id) : null;
	return {
		seat,
		ownPro: own?.plan === 'pro' && !own.organizationId,
		team: i?.team ?? null,
		state: !open
			? 'gone'
			: i.email.toLowerCase() === locals.user!.email.toLowerCase()
				? 'ok'
				: 'other',
		// Only shown to someone who holds the link that went to this address.
		invited: open ? i.email : null
	};
};

export const actions = {
	default: async ({ params, request }) => {
		try {
			await auth.api.acceptInvitation({
				body: { invitationId: params.id },
				headers: request.headers
			});
		} catch (e) {
			if (!(e instanceof APIError)) throw e;
			return fail(400, { error: 'The invite could not be accepted. Ask for a new one.' });
		}
		redirect(303, '/app');
	}
};
