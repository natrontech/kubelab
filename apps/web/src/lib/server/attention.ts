// What needs an admin now: the overview's "Needs attention" strip and the nav badges.
// The first three are the orchestrator's Slack checks (services/lab/internal/orchestrator/alert.go)
// at the same queries and red thresholds, read from Postgres. Its fourth, failed provider calls,
// lives only in the orchestrator's memory, so it cannot show here.
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { FAILED_START, labCap } from '#lib/server/admin.ts';
import { systemChecks } from '#lib/server/system.ts';

export type Level = 'critical' | 'warning';
export type Issue = { level: Level; title: string; detail: string; href: string; action: string };
export type Badge = { n: number; level?: Level };
export type Attention = { at: number; issues: Issue[]; badges: Record<string, Badge> };

type Row = {
	boot: number;
	noStart: number;
	stopping: number;
	failed: number;
	vms: number;
	paused: boolean;
	pausedAt: number | null;
	escalated: number;
	waiting: number;
	oldest: number | null;
	errorsHour: number;
	errorsDay: number;
};

const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;
const fleet = { href: '/admin/fleet', action: 'Open fleet' };

/** Red at the Slack threshold, amber below it, nothing at zero. */
function slack(k: number, red: number, title: string, detail: string): Issue[] {
	return k ? [{ level: k >= red ? 'critical' : 'warning', title, detail, ...fleet }] : [];
}

async function compute(): Promise<Attention> {
	const [[r], checks] = await Promise.all([
		db.execute<Row>(sql`select
			(select count(*) from pool_log where action = 'delete' and reason in ('boot_failed', 'rebuild_failed')
				and at > now() - interval '30 minutes')::int as boot,
			(select count(distinct user_id) from environment where error in ('did not start in time', 'cluster did not start')
				and coalesce(stopped_at, updated_at) > now() - interval '30 minutes')::int as "noStart",
			(select count(*) from environment where state = 'stopping' and updated_at < now() - interval '30 minutes')::int as stopping,
			(select count(*) from environment where ${FAILED_START} and updated_at > now() - interval '24 hours')::int as failed,
			(select count(*) from vm where state <> 'deleted')::int as vms,
			coalesce((select value = 'true' from setting where key = 'labs_paused'), false) as paused,
			(select (extract(epoch from updated_at) * 1000)::float8 from setting where key = 'labs_paused') as "pausedAt",
			(select count(*) from support_message where status = 'escalated')::int as escalated,
			(select count(*) from support_message where status in ('new', 'escalated'))::int as waiting,
			(select (extract(epoch from min(created_at)) * 1000)::float8 from support_message
				where status in ('new', 'escalated')) as oldest,
			(select count(*) from server_error where resolved_at is null and last_seen > now() - interval '1 hour')::int as "errorsHour",
			(select count(*) from server_error where resolved_at is null and last_seen > now() - interval '24 hours')::int as "errorsDay"`),
		systemChecks()
	]);
	const at = Date.now();
	// Failed starts and the kill switch have their own rows.
	const sys = checks.filter((c) => c.name !== 'New labs' && c.name !== 'Failed lab starts');
	const bad = sys.filter((c) => c.level === 'bad');
	const warn = sys.filter((c) => c.level === 'warn');
	const cap = labCap();
	const days = r.oldest ? Math.floor((at - r.oldest) / 86_400_000) : 0;

	const issues: Issue[] = [
		...(r.paused
			? [
					{
						level: 'critical' as const,
						title: 'New labs are paused',
						detail: r.pausedAt
							? `Since ${new Date(r.pausedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC`
							: 'The kill switch is on',
						href: '/admin#danger-title',
						action: 'Resume'
					}
				]
			: []),
		...bad.map((c) => ({
			level: 'critical' as const,
			title: `${c.name}: ${c.value}`,
			detail: c.detail ?? 'See the system checks',
			href: '/admin/system',
			action: 'Open system'
		})),
		...slack(r.boot, 2, 'New lab VMs do not boot', `${n(r.boot, 'VM')} reaped in 30 min`),
		...slack(r.noStart, 3, 'Labs do not start', `${n(r.noStart, 'learner')} in 30 min`),
		...slack(r.stopping, 1, 'Labs hang in stopping', `${n(r.stopping, 'lab')} for over 30 min`),
		...(warn.length
			? [
					{
						level: 'warning' as const,
						title:
							n(warn.length, 'system check needs', 'system checks need') + ' a look',
						detail: warn.map((c) => c.name).join(', '),
						href: '/admin/system',
						action: 'Open system'
					}
				]
			: []),
		...(r.vms >= cap
			? [
					{
						level: 'warning' as const,
						title: 'Machine cap reached',
						detail: `${r.vms} of ${cap} lab machines, new labs wait`,
						...fleet
					}
				]
			: []),
		...(r.failed
			? [
					{
						level: 'warning' as const,
						title: 'Lab starts failed',
						detail: `${r.failed} in 24 h`,
						...fleet
					}
				]
			: []),
		...(r.escalated || days >= 1
			? [
					{
						level: 'warning' as const,
						title: 'Support is waiting',
						detail: [
							r.escalated && `${r.escalated} escalated`,
							days >= 1 && `oldest ${n(days, 'day')}`
						]
							.filter(Boolean)
							.join(', '),
						href: '/admin/support',
						action: 'Open support'
					}
				]
			: []),
		...(r.errorsHour
			? [
					{
						level: 'warning' as const,
						title: 'New errors',
						detail: `${n(r.errorsHour, 'group')} in the last hour`,
						href: '/admin/errors',
						action: 'Open errors'
					}
				]
			: [])
	];
	// Critical first; the order above holds within a level.
	issues.sort((a, b) => (a.level === b.level ? 0 : a.level === 'critical' ? -1 : 1));
	const worst = (xs: Issue[]): Badge => ({
		n: xs.length,
		level: xs.some((i) => i.level === 'critical')
			? 'critical'
			: xs.length
				? 'warning'
				: undefined
	});
	return {
		at,
		issues,
		badges: {
			'/admin': worst(issues),
			'/admin/fleet': worst(issues.filter((i) => i.href === fleet.href)),
			'/admin/system': {
				n: bad.length + warn.length,
				level: bad.length ? 'critical' : warn.length ? 'warning' : undefined
			},
			'/admin/support': { n: r.waiting, level: r.escalated ? 'warning' : undefined },
			'/admin/errors': { n: r.errorsDay, level: r.errorsHour ? 'warning' : undefined }
		}
	};
}

// ponytail: no cache. The admin layout loads it once per page load, after a form action and
// every 30 s per open tab, so a pause or a fix shows at once.
export const attention = compute;
