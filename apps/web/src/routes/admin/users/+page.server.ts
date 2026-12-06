import { fail } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, asc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { session, user } from '#lib/server/db/schema.ts';
import { auth } from '#lib/server/auth.ts';
import { planFor, stopEnv } from '#lib/server/lab.ts';
import { stopRenewals } from '#lib/server/billing.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import { dropAssignments } from '#lib/server/workshop.ts';

const LIMIT = 25;
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// Counts until someone searches; names and emails only for matches.
export const load = async ({ locals, url }) => {
	const self = requireAdmin(locals).id;
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
	const [counts] = await db.execute<{
		total: number;
		verified: number;
		admins: number;
		banned: number;
	}>(sql`select count(*)::int as total,
		count(*) filter (where email_verified)::int as verified,
		count(*) filter (where role = 'admin')::int as admins,
		count(*) filter (where banned)::int as banned
		from "user"`);
	if (q.length < 3) return { q, self, counts: { ...counts }, users: null, more: false };
	const rows = await db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
			banned: user.banned,
			verified: user.emailVerified,
			xp: sql<number>`(select coalesce(sum(x.amount), 0) from xp_event x where x.user_id = "user"."id")::int`,
			last: sql<number | null>`(extract(epoch from greatest(
				(select max(c.created_at) from check_run c where c.user_id = "user"."id"),
				(select max(e.requested_at) from environment e where e.user_id = "user"."id"),
				(select max(s.updated_at) from session s where s.user_id = "user"."id" and s.impersonated_by is null)
			)) * 1000)::float8`
		})
		.from(user)
		// A user ID from an event or a log finds its account too.
		.where(or(ilike(user.email, `%${likeEscape(q)}%`), eq(user.id, q)))
		.orderBy(asc(user.email))
		.limit(LIMIT + 1);
	const shown = rows.slice(0, LIMIT);
	// ponytail: one plan lookup per row; fine for 25 rows.
	const plans = await Promise.all(shown.map((r) => planFor(r.id)));
	return {
		q,
		self,
		counts: { ...counts },
		users: shown.map((r, i) => ({ ...r, plan: plans[i].plan.name })),
		more: rows.length > LIMIT
	};
};

async function call(fn: () => Promise<unknown>) {
	try {
		await fn();
		return null;
	} catch (e) {
		if (e instanceof APIError) return fail(400, { error: e.body?.message ?? e.message });
		throw e;
	}
}

async function target(request: Request, self: string) {
	const f = await request.formData();
	const id = String(f.get('id') ?? '');
	return { f, id, self: id === self };
}

export const actions = {
	ban: async ({ locals, request }) => {
		const u = requireAdmin(locals);
		const { id, self } = await target(request, u.id);
		if (self) return fail(400, { error: 'You cannot suspend your own account.' });
		const [t] = await db.select({ role: user.role }).from(user).where(eq(user.id, id));
		if (t?.role === 'admin') return fail(400, { error: 'Remove the admin role first.' });
		await audit('admin_ban', u.id, { user: id });
		const failed = await call(() =>
			auth.api.banUser({
				body: { userId: id, banReason: 'Suspended by an admin' },
				headers: request.headers
			})
		);
		if (failed) return failed;
		// The lab stops too; its archive stays as evidence (ADR 0004).
		await stopEnv(id);
		const done = 'Account suspended. Its sessions are signed out and its lab stops.';
		try {
			const n = await stopRenewals(id);
			return { done: n ? `${done} Its subscription stops renewing.` : done };
		} catch (e) {
			console.error('suspend: stopping renewals failed', e);
			return fail(502, {
				error: `${done} Stripe did not answer: cancel its subscription in Stripe.`
			});
		}
	},

	unban: async ({ locals, request }) => {
		const u = requireAdmin(locals);
		const { id } = await target(request, u.id);
		await audit('admin_unban', u.id, { user: id });
		const failed = await call(() =>
			auth.api.unbanUser({ body: { userId: id }, headers: request.headers })
		);
		if (failed) return failed;
		return {
			done: 'Account active again. A subscription that the suspension stopped from renewing still ends at its period end.'
		};
	},

	role: async ({ locals, request }) => {
		const u = requireAdmin(locals);
		const { f, id, self } = await target(request, u.id);
		const role = f.get('role') === 'admin' ? 'admin' : 'user';
		if (self) return fail(400, { error: 'You cannot change your own role.' });
		// Two admins removing each other at once would leave none: one change at a time,
		// and the acting admin must still be one. A try-lock: a waiting request would hold a
		// pool connection that the lock holder needs for setRole.
		const failed = await db.transaction(async (tx) => {
			const [l] = await tx.execute<{ ok: boolean }>(
				sql`select pg_try_advisory_xact_lock(hashtext('admin_role')) as ok`
			);
			if (!l.ok) return fail(409, { error: 'Another role change is running. Try again.' });
			const [me] = await tx.select({ role: user.role }).from(user).where(eq(user.id, u.id));
			if (me?.role !== 'admin') return fail(403, { error: 'You are no longer an admin.' });
			await audit('admin_set_role', u.id, { user: id, role });
			// Make admin then Remove admin leaves a plain user: a trainer's assignments go too.
			// First, so a failed delete leaves the role as it was.
			if (role === 'user') await dropAssignments(id, tx);
			return call(() =>
				auth.api.setRole({ body: { userId: id, role }, headers: request.headers })
			);
		});
		if (failed) return failed;
		// A former admin's impersonations end with the role.
		if (role === 'user') await db.delete(session).where(eq(session.impersonatedBy, id));
		return { done: role === 'admin' ? 'Now an admin.' : 'Admin role removed.' };
	}
};
