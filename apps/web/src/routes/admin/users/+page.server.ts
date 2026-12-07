import { fail } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { session, user } from '#lib/server/db/schema.ts';
import { auth } from '#lib/server/auth.ts';
import { stopEnv, userPlans } from '#lib/server/lab.ts';
import { stopRenewals } from '#lib/server/billing.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import { dropAssignments } from '#lib/server/workshop.ts';
import { plans, rank, type PlanId } from '#lib/plans.ts';

const PER_PAGE = 50;
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const pick = <T extends string>(v: string | null, from: readonly T[]) =>
	from.find((x) => x === v) ?? null;

type Row = {
	id: string;
	name: string;
	email: string;
	role: string | null;
	banned: boolean | null;
	verified: boolean;
	plan: PlanId;
	created: number;
	signIn: number | null;
	solved: number;
	minutes: number;
};

// Every account, newest first: one query for the page, one for the count.
export const load = async ({ locals, url }) => {
	const self = requireAdmin(locals).id;
	const p = url.searchParams;
	const q = (p.get('q') ?? '').trim().slice(0, 100);
	const plan = pick(p.get('plan'), rank);
	const role = pick(p.get('role'), ['admin', 'trainer', 'user'] as const);
	const verified = pick(p.get('verified'), ['yes', 'no'] as const);
	const sort = p.get('sort') === 'signin' ? 'signin' : 'signup';
	const dir: 'asc' | 'desc' = p.get('dir') === 'asc' ? 'asc' : 'desc';

	const like = `%${likeEscape(q)}%`;
	const where = [
		// A user ID from an event or a log finds its account too.
		q && sql`(u.email ilike ${like} or u.name ilike ${like} or u.id = ${q})`,
		plan && sql`coalesce(p.plan, 'free') = ${plan}`,
		role === 'user'
			? sql`coalesce(u.role, 'user') not in ('admin', 'trainer')`
			: role && sql`u.role = ${role}`,
		verified && sql`u.email_verified = ${verified === 'yes'}`
	].filter((c) => !!c);
	const from = sql`from "user" u left join ${userPlans()} p on p.user_id = u.id
		${where.length ? sql`where ${sql.join(where, sql` and `)}` : sql``}`;

	const [[counts], [{ total }]] = await Promise.all([
		db.execute<{ total: number; verified: number; admins: number; banned: number }>(
			sql`select count(*)::int as total,
				count(*) filter (where email_verified)::int as verified,
				count(*) filter (where role = 'admin')::int as admins,
				count(*) filter (where banned)::int as banned
				from "user"`
		),
		db.execute<{ total: number }>(sql`select count(*)::int as total ${from}`)
	]);
	const pages = Math.max(1, Math.ceil(total / PER_PAGE));
	const page = Math.min(pages, Math.max(1, Math.floor(Number(p.get('page'))) || 1));
	// Never signed in sorts last when newest first, first when oldest first.
	const order = sql.raw(
		sort === 'signin'
			? `"signIn" ${dir} nulls ${dir === 'desc' ? 'last' : 'first'}, u.created_at desc, u.id`
			: `u.created_at ${dir}, u.id`
	);
	const rows = await db.execute<Row>(sql`select u.id, u.name, u.email, u.role, u.banned,
		u.email_verified as verified, coalesce(p.plan, 'free') as plan,
		(extract(epoch from u.created_at) * 1000)::float8 as created,
		(extract(epoch from (select max(e.created_at) from event e
			where e.user_id = u.id and e.name = 'sign_in')) * 1000)::float8 as "signIn",
		(select count(*) from exercise_progress x
			where x.user_id = u.id and x.completed_at is not null)::int as solved,
		-- As minutesUsed in lab.ts: the part of each lab inside this month (UTC).
		(select coalesce(sum(extract(epoch from (coalesce(e.stopped_at, now())
			- greatest(e.ready_at, date_trunc('month', now(), 'UTC')))) / 60), 0)
			from environment e where e.user_id = u.id and e.ready_at is not null
			and coalesce(e.stopped_at, now()) > date_trunc('month', now(), 'UTC'))::int as minutes
		${from} order by ${order} limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`);

	return {
		self,
		counts: { ...counts },
		filters: { q, plan, role, verified, sort, dir },
		page,
		pages,
		total,
		perPage: PER_PAGE,
		users: rows.map((r) => ({ ...r, plan: plans[r.plan]?.name ?? r.plan }))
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
