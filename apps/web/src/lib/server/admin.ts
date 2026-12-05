// Admin console: the access rule and the overview aggregates. Overview queries
// return counts only, never names or emails.
import { error } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { LAB_MAX_VMS } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { needsTwoFactorSetup } from '#lib/mfa.ts';

export function requireAdmin(locals: App.Locals) {
	const u = locals.user;
	if (!u || u.role !== 'admin') error(403, 'This page is for admins.');
	if (needsTwoFactorSetup(u)) error(403, 'Turn on two-factor sign-in first.');
	return u;
}

export const labCap = () => LAB_MAX_VMS;

export const RANGES = { today: 'Today', '7d': '7 days', '30d': '30 days' } as const;
export type Range = keyof typeof RANGES;

/** [from, to) of the range and of the period before it. */
export function period(range: Range, now = new Date()) {
	const day = 86_400_000;
	const len = range === '30d' ? 30 * day : range === '7d' ? 7 * day : day;
	const from =
		range === 'today'
			? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
			: new Date(now.getTime() - len);
	return {
		from,
		to: now,
		prevFrom: new Date(from.getTime() - len),
		prevTo: new Date(now.getTime() - len)
	};
}

type Kpis = { signups: number; active: number; hours: number; failed: number };

/** Period metrics. Lab hours count only the part of each session inside the period. */
export async function kpis(fromDate: Date, toDate: Date): Promise<Kpis> {
	const from = fromDate.toISOString();
	const to = toDate.toISOString();
	const [r] = await db.execute<Kpis>(sql`select
		(select count(*) from "user" where created_at >= ${from}::timestamptz and created_at < ${to}::timestamptz)::int as signups,
		(select count(*) from (
			select user_id from check_run where created_at >= ${from}::timestamptz and created_at < ${to}::timestamptz
			union
			select user_id from environment where requested_at >= ${from}::timestamptz and requested_at < ${to}::timestamptz
		) a)::int as active,
		(select coalesce(sum(extract(epoch from (
			least(coalesce(stopped_at, now()), ${to}::timestamptz) - greatest(ready_at, ${from}::timestamptz)
		))) / 3600, 0) from environment
			where ready_at is not null and ready_at < ${to}::timestamptz
			and coalesce(stopped_at, now()) > ${from}::timestamptz)::float8 as hours,
		(select count(*) from environment where state = 'failed'
			and requested_at >= ${from}::timestamptz and requested_at < ${to}::timestamptz)::int as failed`);
	return r;
}

/** Numbers that describe now, not a period. */
export async function snapshot() {
	const [r] = await db.execute<{ running: number; paying: number }>(sql`select
		(select count(*) from environment where state = 'ready')::int as running,
		(select count(*) from subscription where status in ('active', 'trialing', 'paid')
			and current_period_end > now())::int as paying`);
	return r;
}

/** Per UTC day: sign-ups and learners whose first passing check fell on that day. */
export async function daily(fromDate: Date) {
	// ponytail: correlated subqueries per day are fine up to a few thousand users.
	return db.execute<{ day: string; signups: number; firstPass: number }>(sql`
		with days as (
			select generate_series(date_trunc('day', ${fromDate.toISOString()}::timestamptz), date_trunc('day', now()), interval '1 day') as d
		), firsts as (
			select min(created_at) as f from check_run where total > 0 and passed = total group by user_id
		)
		select to_char(d, 'YYYY-MM-DD') as day,
			(select count(*) from "user" where created_at >= d and created_at < d + interval '1 day')::int as signups,
			(select count(*) from firsts where f >= d and f < d + interval '1 day')::int as "firstPass"
		from days order by d`);
}

export type FleetRow = {
	size: string;
	warm: number;
	claimed: number;
	starting: number;
	deleting: number;
	failed: number;
};

/** VMs by size class, plus lab starts that failed in the last hour. */
export async function fleet() {
	return db.execute<FleetRow>(sql`
		with v as (
			select size,
				count(*) filter (where state = 'ready' and env_id is null)::int as warm,
				count(*) filter (where env_id is not null and state in ('creating', 'booting', 'ready'))::int as claimed,
				count(*) filter (where (state in ('creating', 'booting') and env_id is null) or state = 'rebuilding')::int as starting,
				count(*) filter (where state = 'deleting')::int as deleting
			from vm where state <> 'deleted' group by size
		), f as (
			select size, count(*)::int as failed from environment
			where state = 'failed' and updated_at > now() - interval '1 hour' group by size
		)
		select coalesce(v.size, f.size) as size, coalesce(warm, 0) as warm, coalesce(claimed, 0) as claimed,
			coalesce(starting, 0) as starting, coalesce(deleting, 0) as deleting, coalesce(failed, 0) as failed
		from v full join f on f.size = v.size order by 1`);
}

export async function labsPaused() {
	const [r] = await db.execute<{ value: string; at: number }>(
		sql`select value, (extract(epoch from updated_at) * 1000)::float8 as at from setting where key = 'labs_paused'`
	);
	return { paused: r?.value === 'true', at: r?.at ?? null };
}
