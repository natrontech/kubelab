// Product analytics for /admin/insights. Aggregates only: no query returns a name, an
// email or a user id. Admin accounts are left out everywhere.
import { sql, type SQL } from 'drizzle-orm';
import { cached } from '#lib/server/cache.ts';
import { db } from '#lib/server/db/index.ts';
import {
	cohortTable,
	featureTable,
	FEATURES,
	funnelSteps,
	rangeWindow,
	stuck,
	type CohortCount,
	type ExerciseCounts,
	type FeatureCount,
	type FunnelCounts,
	type Range
} from '#lib/insights.ts';

/** Events that make a learner active: they did something, more than signing in. */
export const LEARN = [
	'env_start',
	'exercise_start',
	'check_run',
	'exercise_complete',
	'exam_start',
	'exam_finish',
	'help_request',
	'workshop_join'
];
const list = (names: readonly string[]) =>
	sql`(${sql.join(
		names.map((n) => sql`${n}`),
		sql`, `
	)})`;
const learn = list(LEARN);
// Joined in the feature queries: admin accounts never count.
const learner = (alias: string) =>
	sql.raw(`join "user" u on u.id = ${alias}.user_id and u.role is distinct from 'admin'`);

const iso = (d: Date) => d.toISOString();

/**
 * Learners who signed up in [from, to), followed to today. Each step counts only learners who
 * reached every step before it. Medians are seconds from the step before, where both are known.
 */
export async function funnel(from: Date, to: Date): Promise<FunnelCounts> {
	// t1..t6 per learner: index lookups on (user_id, ...) for each table.
	const n = sql.raw(
		[0, 1, 2, 3, 4, 5, 6].map((k) => `count(*) filter (where depth > ${k})`).join(', ')
	);
	const m = sql.raw(
		[1, 2, 3, 4, 5, 6]
			.map(
				(k) =>
					`percentile_cont(0.5) within group (order by greatest(extract(epoch from t${k} - t${k - 1}), 0))
						filter (where depth > ${k} and t${k - 1} is not null and t${k} is not null)`
			)
			.join(', ')
	);
	// Both events come after sign-up, so a range scan on event_name_created finds them. The
	// other steps are index lookups per learner.
	const first = (names: SQL) => sql`(select user_id, min(created_at) as t from event
		where name in ${names} and created_at >= ${iso(from)}::timestamptz group by user_id)`;
	const [r] = await db.execute<FunnelCounts>(sql`
		with t as (
			select u.created_at as t0, u.email_verified as v, a.t as t1, t2, t3, t4, t5, f.t as t6
			from "user" u
				left join ${first(sql`('email_verified')`)} a on a.user_id = u.id
				left join ${first(sql`('upgrade', 'hours')`)} f on f.user_id = u.id,
				lateral (select min(requested_at) as t2 from environment where user_id = u.id) b,
				lateral (select min(created_at) as t3 from check_run where user_id = u.id) c,
				lateral (select min(created_at) as t4 from check_run where user_id = u.id and total > 0 and passed = total) d,
				lateral (select min(completed_at) as t5 from exercise_progress where user_id = u.id) e
			where u.created_at >= ${iso(from)}::timestamptz and u.created_at < ${iso(to)}::timestamptz
				and u.role is distinct from 'admin'
		), d as (
			select *, case when not (v or t1 is not null) then 1 when t2 is null then 2 when t3 is null then 3
				when t4 is null then 4 when t5 is null then 5 when t6 is null then 6 else 7 end as depth
			from t
		)
		select array[${n}]::int[] as n, array[null, ${m}]::float8[] as m from d`);
	return { n: r.n, m: r.m };
}

export type ActiveDay = { day: string; dau: number; wau: number; mau: number };

/** Per UTC day of [from, to): learners active that day, in the 7 and in the 30 days up to it. */
export async function activity(from: Date, to: Date) {
	// A learner counts in the k-day window from the first day of a run of active days (gaps under
	// k days) to k - 1 days after its last day. So +1 where a run starts, -1 k days after it ends,
	// and a running sum from 29 days before the range, where the events start.
	const rows = await db.execute<ActiveDay>(sql`
		with days as (
			select d::date as d from generate_series(
				(${iso(from)}::timestamptz at time zone 'UTC')::date - 29,
				((${iso(to)}::timestamptz - interval '1 microsecond') at time zone 'UTC')::date,
				interval '1 day') d
		), a as (
			select distinct (e.created_at at time zone 'UTC')::date as d, e.user_id
			from event e join "user" u on u.id = e.user_id and u.role is distinct from 'admin'
			where e.name in ${learn}
				and e.created_at >= ${iso(from)}::timestamptz - interval '29 days'
				and e.created_at < ${iso(to)}::timestamptz
		), l as (
			select d, d - lag(d) over u as back, lead(d) over u - d as ahead
			from a window u as (partition by user_id order by d)
		), w as (
			select d, sum(dau) as dau, sum(v7) as v7, sum(v30) as v30 from (
				select d, 1 as dau, case when back is null or back >= 7 then 1 else 0 end as v7,
					case when back is null or back >= 30 then 1 else 0 end as v30 from l
				union all select d + 7, 0, -1, 0 from l where ahead is null or ahead >= 7
				union all select d + 30, 0, 0, -1 from l where ahead is null or ahead >= 30
			) x group by d
		)
		select day, dau, wau, mau from (
			select days.d, to_char(days.d, 'YYYY-MM-DD') as day, coalesce(w.dau, 0)::int as dau,
				(sum(coalesce(w.v7, 0)) over (order by days.d))::int as wau,
				(sum(coalesce(w.v30, 0)) over (order by days.d))::int as mau
			from days left join w on w.d = days.d
		) z where d >= (${iso(from)}::timestamptz at time zone 'UTC')::date order by d`);
	return rows.map((r) => ({ ...r }));
}

/** Sign-up weeks (Monday, UTC) of [from, to), and per week k after each sign-up who was active. */
export async function cohorts(from: Date, to: Date) {
	const rows = await db.execute<CohortCount>(sql`
		with c as (
			select id, created_at, date_trunc('week', created_at at time zone 'UTC')::date as wk from "user"
			where created_at >= ${iso(from)}::timestamptz and created_at < ${iso(to)}::timestamptz
				and role is distinct from 'admin'
		), a as (
			select distinct c.wk, c.id, floor(extract(epoch from e.created_at - c.created_at) / 604800)::int as k
			-- The constant lower bound lets the planner range-scan event_name_created.
			from c join event e on e.user_id = c.id and e.name in ${learn}
				and e.created_at >= c.created_at and e.created_at >= ${iso(from)}::timestamptz
				and e.created_at < ${iso(to)}::timestamptz
		)
		select to_char(s.wk, 'YYYY-MM-DD') as week, s.size, x.k, x.n
		from (select wk, count(*)::int as size from c group by wk) s
			left join (select wk, k, count(*)::int as n from a group by wk, k) x on x.wk = s.wk
		order by s.wk, x.k`);
	return rows.map((r) => ({ ...r }));
}

// Features counted from their own tables instead of events.
const FROM_TABLES = new Set(['exam_timeout', 'certificate', 'invite_signup']);

/**
 * Uses and learners per feature in [from, to). _active: learners with a learning event.
 * A practice exam ran out of time when it expired, or is still active past its deadline:
 * an attempt nobody opens again is never settled.
 */
export async function features(from: Date, to: Date) {
	const f = iso(from);
	const t = iso(to);
	const events = FEATURES.map(([k]) => k).filter((k) => !FROM_TABLES.has(k));
	const rows = await db.execute<FeatureCount>(sql`
		select e.name as key, count(*)::int as uses, count(distinct e.user_id)::int as learners
		from event e ${learner('e')}
		where e.name in ${list(events)} and e.created_at >= ${f}::timestamptz and e.created_at < ${t}::timestamptz
		group by e.name
		union all
		select '_active', 0, count(distinct e.user_id)::int from event e ${learner('e')}
		where e.name in ${learn} and e.created_at >= ${f}::timestamptz and e.created_at < ${t}::timestamptz
		union all
		select 'exam_timeout', count(*)::int, count(distinct a.user_id)::int from exam_attempt a ${learner('a')}
		where a.started_at >= ${f}::timestamptz and a.started_at < ${t}::timestamptz
			and (a.state = 'expired' or (a.state = 'active' and a.deadline_at < ${t}::timestamptz))
		union all
		select 'certificate', count(*)::int, count(distinct c.user_id)::int from certificate c ${learner('c')}
		where c.created_at >= ${f}::timestamptz and c.created_at < ${t}::timestamptz and c.revoked_at is null
		union all
		select 'invite_signup', count(*)::int, count(distinct r.referred_by)::int from referral r ${learner('r')}
		where r.referred_by is not null and r.created_at >= ${f}::timestamptz and r.created_at < ${t}::timestamptz`);
	return rows.map((r) => ({ ...r }));
}

/** Per exercise started in [from, to): see ExerciseCounts. */
export async function exercises(from: Date, to: Date) {
	const f = iso(from);
	const t = iso(to);
	const rows = await db.execute<ExerciseCounts>(sql`
		with p as (
			select p.user_id, p.exercise_id, p.created_at, p.completed_at from exercise_progress p ${learner('p')}
			where p.created_at >= ${f}::timestamptz and p.created_at < ${t}::timestamptz
		), r as (
			select user_id, exercise_id, count(*)::int as runs from check_run
			where created_at >= ${f}::timestamptz and created_at < ${t}::timestamptz group by 1, 2
		)
		select p.exercise_id as exercise, count(*)::int as started, count(p.completed_at)::int as completed,
			coalesce(sum(r.runs), 0)::int as runs,
			count(*) filter (where p.created_at < ${t}::timestamptz - interval '7 days')::int as aged,
			count(*) filter (where p.created_at < ${t}::timestamptz - interval '7 days'
				and p.completed_at is null)::int as stale
		from p left join r using (user_id, exercise_id)
		group by p.exercise_id`);
	return rows.map((r) => ({ ...r }));
}

export type PaywallCount = { wall: string; views: number; learners: number };

/**
 * paywall_view events in [from, to) by wall (events.ts paywall()), and `learners`: who saw
 * any wall. A view is one learner meeting one wall on one UTC day.
 */
export async function paywalls(from: Date, to: Date) {
	const rows = await db.execute<PaywallCount & { any: boolean }>(sql`
		select e.props->>'wall' as wall, count(*)::int as views,
			count(distinct e.user_id)::int as learners, grouping(e.props->>'wall') = 1 as any
		from event e ${learner('e')}
		where e.name = 'paywall_view' and e.created_at >= ${iso(from)}::timestamptz
			and e.created_at < ${iso(to)}::timestamptz
		group by grouping sets ((e.props->>'wall'), ())`);
	return {
		walls: rows
			.filter((r) => !r.any)
			.map(({ wall, views, learners }) => ({ wall: wall ?? '', views, learners }))
			.sort((a, b) => b.views - a.views || a.wall.localeCompare(b.wall)),
		learners: rows.find((r) => r.any)?.learners ?? 0
	};
}

const TTL = 5 * 60_000;

type Insights = Awaited<ReturnType<typeof compute>>;

async function compute(range: Range) {
	const { from, to } = rangeWindow(range);
	const [f, days, c, use, ex, walls] = await Promise.all([
		funnel(from, to),
		activity(from, to),
		cohorts(from, to),
		features(from, to),
		exercises(from, to),
		paywalls(from, to)
	]);
	return {
		at: to.getTime(),
		funnel: funnelSteps(f),
		days,
		cohorts: cohortTable(c, to),
		features: featureTable(use),
		paywall: walls,
		stuck: stuck(ex)
	};
}

/** The page's numbers, computed at most every five minutes per range. */
export const insights = (range: Range) => cached(`insights:${range}`, TTL, () => compute(range));
