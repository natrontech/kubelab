// Admin console: the access rule and the overview aggregates. Overview queries
// return counts only, never names or emails.
import { error } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { LAB_MAX_VMS } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { LEARN } from '#lib/server/insights.ts';

/**
 * A lab start that never got ready and ended with an error. Only "no capacity" ends
 * in state failed; provisioning failures go through stopping. A suspension is no failure.
 */
export const FAILED_START = sql`(ready_at is null and error is not null and error <> 'account suspended')`;

export function requireAdmin(locals: App.Locals) {
	const u = locals.user;
	if (!u || u.role !== 'admin') error(403, 'This page is for admins.');
	if (locals.passkeyMissing) error(403, 'Add a passkey first.');
	return u;
}

export const labCap = () => LAB_MAX_VMS;

export const RANGES = { today: 'Today', '7d': '7 days', '30d': '30 days' } as const;
export type Range = keyof typeof RANGES;

/** [from, to) of the range and of the period before it. */
export function period(range: Range, now = new Date()) {
	// Whole UTC days up to now, like the daily table: today, plus 6 or 29 days before it.
	const days = range === '30d' ? 30 : range === '7d' ? 7 : 1;
	const len = days * 86_400_000;
	const from = new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days + 1)
	);
	return {
		from,
		to: now,
		prevFrom: new Date(from.getTime() - len),
		prevTo: new Date(now.getTime() - len)
	};
}

export type Pulse = {
	signupsToday: number;
	signups7: number;
	signupsPrev7: number;
	active7: number;
	activePrev7: number;
	running: number;
	machines: number;
	support: number;
	escalated: number;
	liveWorkshops: number;
	nextWorkshops: number;
	failed24: number;
	paying: number;
};

/**
 * The overview's key numbers: now, today (UTC) and the last 7 UTC days against the 7 before.
 * Active learners count as on /admin/insights: a learning event, admins left out.
 */
export async function pulse(now = new Date()) {
	const today = period('today', now).from.toISOString();
	const w = period('7d', now);
	const [from, prevFrom] = [w.from.toISOString(), w.prevFrom.toISOString()];
	const learners = (a: string, b: string) => sql`(select count(distinct e.user_id) from event e
		join "user" u on u.id = e.user_id and u.role is distinct from 'admin'
		where e.name in (${sql.join(
			LEARN.map((n) => sql`${n}`),
			sql`, `
		)}) and e.created_at >= ${a}::timestamptz and e.created_at < ${b}::timestamptz)::int`;
	const [r] = await db.execute<Pulse>(sql`select
		(select count(*) from "user" where created_at >= ${today}::timestamptz)::int as "signupsToday",
		(select count(*) from "user" where created_at >= ${from}::timestamptz)::int as "signups7",
		(select count(*) from "user" where created_at >= ${prevFrom}::timestamptz
			and created_at < ${from}::timestamptz)::int as "signupsPrev7",
		${learners(from, now.toISOString())} as "active7",
		${learners(prevFrom, from)} as "activePrev7",
		(select count(*) from environment where state = 'ready')::int as running,
		(select count(*) from vm where state <> 'deleted')::int as machines,
		(select count(*) from support_message where status in ('new', 'escalated'))::int as support,
		(select count(*) from support_message where status = 'escalated')::int as escalated,
		(select count(*) from workshop where ended_at is null and starts_at <= now()
			and ends_at > now())::int as "liveWorkshops",
		(select count(*) from workshop where ended_at is null and starts_at > now()
			and starts_at < now() + interval '7 days')::int as "nextWorkshops",
		(select count(*) from environment where ${FAILED_START}
			and requested_at > now() - interval '24 hours')::int as "failed24",
		(select count(distinct coalesce(organization_id, user_id)) from subscription
			where status in ('active', 'trialing', 'paid') and current_period_end > now())::int as paying`);
	return { ...r };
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
			where ${FAILED_START} and updated_at > now() - interval '1 hour' group by size
		)
		select coalesce(v.size, f.size) as size, coalesce(warm, 0) as warm, coalesce(claimed, 0) as claimed,
			coalesce(starting, 0) as starting, coalesce(deleting, 0) as deleting, coalesce(failed, 0) as failed
		from v full join f on f.size = v.size order by 1`);
}

/**
 * Billed VM hours per UTC day and size, last 30 days. The provider bills every
 * started hour while a server exists: from created_at (reset when the server is
 * created) to paid_until, or to deleted_at if a delete came late. Each hour
 * counts on the day it started. Rows without provider_id never had a server.
 */
export async function vmHours() {
	return db.execute<{ day: string; size: string | null; hours: number }>(sql`
		with h as (
			select v.size, date_trunc('day', (v.created_at + n * interval '1 hour') at time zone 'UTC') as d
			from vm v, generate_series(0, ceil(extract(epoch from (
				greatest(v.paid_until, coalesce(v.deleted_at, now())) - v.created_at)) / 3600)::int - 1) n
			where v.provider_id is not null
				and greatest(v.paid_until, coalesce(v.deleted_at, now())) > now() - interval '31 days'
		), days as (
			select generate_series(date_trunc('day', now() at time zone 'UTC') - interval '29 days',
				date_trunc('day', now() at time zone 'UTC'), interval '1 day') as d
		)
		select to_char(days.d, 'YYYY-MM-DD') as day, h.size, count(h.size)::int as hours
		from days left join h on h.d = days.d
		group by days.d, h.size order by days.d, h.size`);
}

export type OrgRow = {
	id: string;
	name: string;
	created: number;
	members: number;
	plan: string | null;
	status: string | null;
	seats: number | null;
	live: boolean;
};

// An org's newest subscription, live ones first. "Live" matches planFor in lab.ts.
const orgSub = sql`left join lateral (
	select s.plan, s.status, s.seats,
		(s.status in ('active', 'trialing', 'paid', 'past_due') and s.current_period_end > now()) as live
	from subscription s where s.organization_id = o.id
	order by 4 desc, s.current_period_end desc limit 1
) s on true`;

const orgCols = sql`o.id, o.name, (extract(epoch from o.created_at) * 1000)::float8 as created,
	(select count(*) from member m where m.organization_id = o.id)::int as members,
	s.plan, s.status, s.seats, coalesce(s.live, false) as live`;

/** Organizations, newest first, with member count and plan. No member names. */
export async function orgs(limit: number, offset = 0) {
	return db.execute<OrgRow>(
		sql`select ${orgCols} from organization o ${orgSub} order by o.created_at desc, o.id limit ${limit} offset ${offset}`
	);
}

/** One organization and its members. */
export async function org(id: string) {
	const [o] = await db.execute<OrgRow>(
		sql`select ${orgCols} from organization o ${orgSub} where o.id = ${id}`
	);
	if (!o) return null;
	const members = await db.execute<{
		id: string;
		name: string;
		email: string;
		role: string;
		joined: number;
	}>(sql`select u.id, u.name, u.email, m.role, (extract(epoch from m.created_at) * 1000)::float8 as joined
		from member m join "user" u on u.id = m.user_id
		where m.organization_id = ${id} order by m.created_at`);
	return { org: { ...o }, members: members.map((m) => ({ ...m })) };
}

export async function labsPaused() {
	const [r] = await db.execute<{ value: string; at: number }>(
		sql`select value, (extract(epoch from updated_at) * 1000)::float8 as at from setting where key = 'labs_paused'`
	);
	return { paused: r?.value === 'true', at: r?.at ?? null };
}
