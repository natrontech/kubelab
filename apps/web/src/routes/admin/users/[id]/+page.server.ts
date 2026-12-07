import { error, fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, asc, eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { member, organization, setting, user } from '#lib/server/db/schema.ts';
import { auth } from '#lib/server/auth.ts';
import { activeEnv, bonusKey, bonusPrefix, lastEnv, quota } from '#lib/server/lab.ts';
import { quarantine, stopLab } from '#lib/server/moderation.ts';
import { labFlags } from '#lib/server/fleet.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import { dropAssignments } from '#lib/server/workshop.ts';

const MAX_HOURS = 20;

const ms = (d: Date | null | undefined) => d?.getTime() ?? null;

async function find(id: string) {
	if (!id || id.length > 100) return null;
	const [u] = await db.select().from(user).where(eq(user.id, id));
	return u ?? null;
}

// One learner, for support: names and emails show because an admin opened this account.
export const load = async ({ locals, params }) => {
	const me = requireAdmin(locals);
	const u = await find(params.id);
	if (!u) error(404, 'No account with this ID.');
	const [q, env, last, orgs, [seen], flags] = await Promise.all([
		quota(u.id),
		activeEnv(u.id),
		lastEnv(u.id),
		db
			.select({ id: organization.id, name: organization.name, role: member.role })
			.from(member)
			.innerJoin(organization, eq(organization.id, member.organizationId))
			.where(eq(member.userId, u.id))
			.orderBy(asc(organization.name)),
		db.execute<{ last: number | null }>(sql`select (extract(epoch from greatest(
			(select max(c.created_at) from check_run c where c.user_id = ${u.id}),
			(select max(e.requested_at) from environment e where e.user_id = ${u.id}),
			(select max(s.updated_at) from session s where s.user_id = ${u.id} and s.impersonated_by is null)
		)) * 1000)::float8 as last`),
		labFlags(u.id)
	]);
	return {
		self: u.id === me.id,
		user: {
			id: u.id,
			name: u.name,
			email: u.email,
			role: u.role ?? 'user',
			banned: Boolean(u.banned),
			verified: u.emailVerified,
			createdAt: ms(u.createdAt)!,
			lastActive: seen?.last ?? null
		},
		plan: { name: q.plan.name, source: q.source, once: Boolean(q.plan.once) },
		lab: { used: q.used, total: q.total, bonus: q.bonus, packs: q.packs },
		env: env && {
			state: env.state,
			size: env.size,
			requestedAt: ms(env.requestedAt)!,
			onVM: Boolean(env.vmId)
		},
		// Same rule as FAILED_START: never ready, ended with an error, not a suspension.
		lastError:
			!env && last && !last.readyAt && last.error !== 'account suspended' ? last.error : null,
		orgs,
		flags,
		maxHours: MAX_HOURS
	};
};

async function target(locals: App.Locals, params: { id: string }) {
	const me = requireAdmin(locals);
	const u = await find(params.id);
	if (!u) error(404, 'No account with this ID.');
	return { me, u };
}

export const actions = {
	verify: async ({ locals, params }) => {
		const { me, u } = await target(locals, params);
		if (u.emailVerified) return fail(400, { error: 'This email is already confirmed.' });
		if (u.banned) return fail(400, { error: 'This account is suspended.' });
		await audit('admin_resend_verification', me.id, { user: u.id });
		try {
			// No session headers: Better Auth sends to the address on file only.
			await auth.api.sendVerificationEmail({ body: { email: u.email, callbackURL: '/app' } });
		} catch (e) {
			if (e instanceof APIError) return fail(400, { error: e.body?.message ?? e.message });
			throw e;
		}
		// The mail goes out unless the hourly limit (5 per address) is reached.
		return { done: `Confirmation mail requested for ${u.email}. At most 5 go out an hour.` };
	},

	stop: async ({ locals, params }) => {
		const { me, u } = await target(locals, params);
		const r = await stopLab(me, u.id);
		return 'error' in r ? fail(r.status, { error: r.error }) : r;
	},

	quarantine: async ({ locals, params }) => {
		const { me, u } = await target(locals, params);
		const env = await activeEnv(u.id);
		if (!env) return fail(400, { error: 'No lab is running for this account.' });
		const r = await quarantine(me, env.id);
		return 'error' in r ? fail(r.status, { error: r.error }) : r;
	},

	hours: async ({ locals, params, request }) => {
		const { me, u } = await target(locals, params);
		const raw = String((await request.formData()).get('hours') ?? '').trim();
		const hours = /^\d{1,3}$/.test(raw) ? Number(raw) : NaN;
		if (!(hours >= 1 && hours <= MAX_HOURS))
			return fail(400, {
				error: `Enter whole hours from 1 to ${MAX_HOURS}.`,
				field: 'hours' as const,
				value: raw
			});
		const key = bonusKey(u.id);
		const minutes = String(hours * 60);
		await audit('admin_add_hours', me.id, { user: u.id, hours });
		await db.transaction(async (tx) => {
			// Earlier months no longer count; drop them.
			await tx.execute(
				sql`delete from setting where starts_with(key, ${bonusPrefix(u.id)}) and key <> ${key}`
			);
			await tx
				.insert(setting)
				.values({ key, value: minutes, updatedBy: me.id, updatedAt: new Date() })
				.onConflictDoUpdate({
					target: setting.key,
					set: {
						value: sql`(${setting.value}::int + ${minutes}::int)::text`,
						updatedBy: me.id,
						updatedAt: new Date()
					}
				});
		});
		return { done: `Added ${hours} h for this month.` };
	},

	// Our own action, not Better Auth's set-role: that one knows only admin and user.
	trainer: async ({ locals, params, request }) => {
		const { me, u } = await target(locals, params);
		const on = Boolean((await request.formData()).get('on'));
		if (u.role === 'admin') return fail(400, { error: 'Admins run every workshop already.' });
		await audit(on ? 'admin_make_trainer' : 'admin_remove_trainer', me.id, { user: u.id });
		await db.transaction(async (tx) => {
			await tx
				.update(user)
				.set({ role: on ? 'trainer' : 'user' })
				.where(and(eq(user.id, u.id), sql`coalesce(${user.role}, 'user') <> 'admin'`));
			if (!on) await dropAssignments(u.id, tx);
		});
		return {
			done: on ? 'This account is a trainer now.' : 'This account is no longer a trainer.'
		};
	},

	impersonate: async ({ locals, params, request }) => {
		const { me, u } = await target(locals, params);
		if (u.id === me.id) return fail(400, { error: 'You cannot sign in as yourself.' });
		if (u.role === 'admin')
			return fail(403, { error: 'Admins cannot sign in as another admin.' });
		if (u.banned) return fail(400, { error: 'Unsuspend the account first.' });
		await audit('admin_impersonate', me.id, { user: u.id });
		try {
			await auth.api.impersonateUser({ body: { userId: u.id }, headers: request.headers });
		} catch (e) {
			if (e instanceof APIError) return fail(400, { error: e.body?.message ?? e.message });
			throw e;
		}
		redirect(303, '/app');
	}
};
