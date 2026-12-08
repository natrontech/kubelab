// What needs an admin now: the overview's "Needs attention" strip and the nav badges.
// Red and yellow System checks, which include the orchestrator's lab alerts at their Slack
// thresholds (system.ts), plus what System does not check: the kill switch, support mail
// waiting and new server errors.
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { systemChecks, type Check } from '#lib/server/system.ts';

export type Level = 'critical' | 'warning';
export type Issue = { level: Level; title: string; detail: string; href: string; action: string };
export type Badge = { n: number; level?: Level };
export type Attention = { at: number; issues: Issue[]; badges: Record<string, Badge> };

type Row = {
	paused: boolean;
	pausedAt: number | null;
	escalated: number;
	waiting: number;
	oldest: number | null;
	errorsHour: number;
	errorsDay: number;
};

const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
const check = (level: Level, c: Check): Issue => ({
	level,
	title: c.name,
	detail: c.value,
	href: c.more?.href ?? '/admin/system',
	action: c.more?.label ?? 'Open System'
});

async function compute(): Promise<Attention> {
	const [[r], checks] = await Promise.all([
		db.execute<Row>(sql`select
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
	// The kill switch has its own row below, from the setting it writes.
	const sys = checks.filter((c) => c.name !== 'New labs');
	const bad = sys.filter((c) => c.level === 'bad');
	const warn = sys.filter((c) => c.level === 'warn');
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
		...bad.map((c) => check('critical', c)),
		...warn.map((c) => check('warning', c)),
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
						action: 'Open Support'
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
						action: 'Open Errors'
					}
				]
			: [])
	];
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
			'/admin/fleet': worst(issues.filter((i) => i.href === '/admin/fleet')),
			'/admin/system': worst(
				[...bad, ...warn].map((c) => check(c.level === 'bad' ? 'critical' : 'warning', c))
			),
			'/admin/support': { n: r.waiting, level: r.escalated ? 'warning' : undefined },
			'/admin/errors': { n: r.errorsDay, level: r.errorsHour ? 'warning' : undefined }
		}
	};
}

// ponytail: no cache. The admin layout loads it once per page load, after a form action and
// every 30 s per open tab, so a pause or a fix shows at once.
export const attention = compute;
