import { fail } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { asc, ilike, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { auth } from '#lib/server/auth.ts';
import { planFor, stopEnv } from '#lib/server/lab.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { track } from '#lib/server/events.ts';
import { dropAssignments } from '#lib/server/workshop.ts';

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// Counts until someone searches; names and emails only for matches.
export const load = async ({ locals, url }) => {
	requireAdmin(locals);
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
	if (q.length < 3) return { q, counts: { ...counts }, users: null };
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
				(select max(s.updated_at) from session s where s.user_id = "user"."id")
			)) * 1000)::float8`
		})
		.from(user)
		.where(ilike(user.email, `%${likeEscape(q)}%`))
		.orderBy(asc(user.email))
		.limit(25);
	// ponytail: one plan lookup per row; fine for 25 rows.
	const plans = await Promise.all(rows.map((r) => planFor(r.id)));
	return {
		q,
		counts: { ...counts },
		users: rows.map((r, i) => ({ ...r, plan: plans[i].plan.name }))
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
		const failed = await call(() =>
			auth.api.banUser({
				body: { userId: id, banReason: 'Suspended by an admin' },
				headers: request.headers
			})
		);
		if (failed) return failed;
		// The lab stops too; its archive stays as evidence (ADR 0004).
		await stopEnv(id);
		await track('admin_ban', u.id);
		return { done: 'Account suspended. Its sessions are signed out and its lab stops.' };
	},

	unban: async ({ locals, request }) => {
		const u = requireAdmin(locals);
		const { id } = await target(request, u.id);
		const failed = await call(() =>
			auth.api.unbanUser({ body: { userId: id }, headers: request.headers })
		);
		if (failed) return failed;
		await track('admin_unban', u.id);
		return { done: 'Account active again.' };
	},

	role: async ({ locals, request }) => {
		const u = requireAdmin(locals);
		const { f, id, self } = await target(request, u.id);
		const role = f.get('role') === 'admin' ? 'admin' : 'user';
		if (self) return fail(400, { error: 'You cannot change your own role.' });
		// Make admin then Remove admin leaves a plain user: a trainer's assignments go too.
		// First, so a failed delete leaves the role as it was.
		if (role === 'user') await dropAssignments(id);
		const failed = await call(() =>
			auth.api.setRole({ body: { userId: id, role }, headers: request.headers })
		);
		if (failed) return failed;
		await track('admin_set_role', u.id, { role });
		return { done: role === 'admin' ? 'Now an admin.' : 'Admin role removed.' };
	}
};
