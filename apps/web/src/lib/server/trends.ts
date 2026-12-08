// Daily history for the overview charts: one row per UTC day, today last and partial.
// Aggregates only. Admin accounts never count.
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { cached } from '#lib/server/cache.ts';
import { FAILED_START } from '#lib/server/admin.ts';
import { LEARN } from '#lib/server/insights.ts';

export type Day = {
	day: string;
	signups: number;
	/** Learners whose first fully passing check fell on this day. */
	firstPass: number;
	active: number;
	starts: number;
	failed: number;
	/** Median seconds from request to ready; null on a day without a ready lab. */
	ready: number | null;
	hours: number;
	/** Mean idle VMs over the pool samples; null without samples. */
	warm: number | null;
	errors: number;
};

async function compute(days: number): Promise<Day[]> {
	const from = sql`date_trunc('day', now()) - ${days - 1} * interval '1 day'`;
	const learn = sql.join(
		LEARN.map((n) => sql`${n}`),
		sql`, `
	);
	return db.execute<Day>(sql`
		with days as (select generate_series(${from}, date_trunc('day', now()), interval '1 day') as d),
		e as (
			select date_trunc('day', requested_at) as d, count(*)::int as starts,
				count(*) filter (where ${FAILED_START})::int as failed,
				(percentile_cont(0.5) within group (order by extract(epoch from ready_at - requested_at)))::float8 as ready,
				(coalesce(sum(extract(epoch from coalesce(stopped_at, least(now(), expires_at)) - ready_at)), 0) / 3600)::float8 as hours
			from environment where requested_at >= ${from} group by 1),
		u as (
			select date_trunc('day', created_at) as d, count(*)::int as signups from "user"
			where created_at >= ${from} and role is distinct from 'admin' group by 1),
		f as (
			select date_trunc('day', first) as d, count(*)::int as "firstPass" from (
				select min(created_at) as first from check_run where total > 0 and passed = total group by user_id
			) z where first >= ${from} group by 1),
		a as (
			select date_trunc('day', ev.created_at) as d, count(distinct ev.user_id)::int as active
			from event ev join "user" uu on uu.id = ev.user_id and uu.role is distinct from 'admin'
			where ev.name in (${learn}) and ev.created_at >= ${from} group by 1),
		p as (
			select date_trunc('day', at) as d, avg(idle)::float8 as warm from pool_log
			where action = 'sample' and at >= ${from} group by 1),
		x as (
			select date_trunc('day', first_seen) as d, count(*)::int as errors from server_error
			where first_seen >= ${from} group by 1)
		select to_char(days.d, 'YYYY-MM-DD') as day, coalesce(signups, 0) as signups,
			coalesce("firstPass", 0) as "firstPass", coalesce(active, 0) as active, coalesce(starts, 0) as starts, coalesce(failed, 0) as failed,
			ready, coalesce(hours, 0) as hours, warm, coalesce(errors, 0) as errors
		from days left join e using (d) left join u using (d) left join f using (d) left join a using (d)
			left join p using (d) left join x using (d)
		order by days.d`);
}

/** Five minutes old at most; an expired copy answers while a fresh one computes. */
export const trends = (days: number) => cached(`trends:${days}`, 5 * 60_000, () => compute(days));
