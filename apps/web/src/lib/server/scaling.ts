// The warm pool's scaling on /admin/system: each size now, a 24 hour timeline and
// the orchestrator's decisions in plain words. The orchestrator writes pool_log
// (services/lab/internal/orchestrator/status.go). Counts and codes only.
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';

export type PoolRow = {
	id: string;
	at: number;
	size: string;
	action: string;
	reason: string;
	idle: number;
	busy: number;
	target: number;
	lambda: number;
	reserved: number;
	minPool: number;
};
export type Point = { at: number; idle: number; busy: number; target: number };
export type SizeScaling = {
	size: string;
	idle: number;
	busy: number;
	/** From the newest log row; null when the orchestrator logged nothing in 24 hours. */
	target: number | null;
	timeline: Point[];
	/** Newest first. */
	decisions: (PoolRow & { text: string })[];
};

/** What sets the target, for the sentence. */
function why(r: PoolRow) {
	const parts = [];
	if (r.lambda > 0)
		parts.push(`expected ${r.lambda.toFixed(1)} lab starts per hour at this hour of the week`);
	if (r.minPool > 0 && r.target - r.reserved === r.minPool) parts.push(`minimum ${r.minPool}`);
	if (r.reserved > 0) parts.push(`${r.reserved} reserved for a workshop`);
	return parts.length ? ` (${parts.join(', ')})` : '';
}

const refusals: Record<string, string> = {
	firewall: 'the learner firewall is not confirmed',
	paused: 'the kill switch is on',
	vm_cap: 'the VM cap is reached',
	cooldown: 'creates wait after a provider error',
	create_failed: 'the create failed, see the orchestrator log'
};

/** One decision as a sentence. Unknown codes from a newer orchestrator stay readable. */
export function sentence(r: PoolRow): string {
	const s = r.size;
	const pool = `${r.idle} idle, target ${r.target}`;
	const texts: Record<string, () => string> = {
		'create/below_target': () => `Created 1 ${s}: ${pool}${why(r)}.`,
		'rebuild/below_target': () =>
			`Rebuilt 1 ${s} after a lab ended, because the pool is short: ${pool}${why(r)}.`,
		'rebuild/paid_time_left': () =>
			`Rebuilt 1 ${s} after a lab ended: its paid hour still runs, so it waits in the pool at no extra cost (${pool}).`,
		'extend/needed': () => `Kept 1 idle ${s} for another paid hour: ${pool}${why(r)}.`,
		'delete/paid_hour_ending': () =>
			`Deleted 1 idle ${s}: its paid hour ends and the pool is above target (${pool}).`,
		'delete/lab_ended': () =>
			`Deleted 1 ${s} after a lab ended: its paid hour ends within 8 minutes and the pool is not short (${pool}).`,
		'delete/paused': () => `Deleted 1 ${s}: the kill switch is on.`,
		'delete/firewall': () =>
			`Deleted 1 ${s} after a lab ended instead of rebuilding it: the learner firewall is not confirmed.`,
		'delete/silent': () => `Deleted 1 idle ${s}: its agent went silent.`,
		'delete/env_gone': () => `Deleted 1 ${s}: its lab no longer exists.`,
		'delete/boot_failed': () => `Deleted 1 ${s}: it did not boot within 15 minutes.`,
		'delete/rebuild_failed': () => `Deleted 1 ${s}: its rebuild failed.`,
		'target/start': () => `Orchestrator started: target ${r.target}${why(r)}.`,
		'target/demand': () => `Target is now ${r.target}: demand changed${why(r)}.`,
		'target/reservation': () =>
			`Target is now ${r.target}: a workshop reservation changed${why(r)}.`,
		'target/min_pool': () => `Target is now ${r.target}: the minimum changed${why(r)}.`
	};
	const t = texts[`${r.action}/${r.reason}`];
	if (t) return t();
	if (r.action === 'refuse')
		return `Could not create a ${s}: ${refusals[r.reason] ?? r.reason} (${pool}).`;
	return `${r.action} ${s}: ${r.reason} (${pool}).`;
}

export async function poolScaling(): Promise<SizeScaling[]> {
	const [rows, live] = await Promise.all([
		db.execute<PoolRow>(sql`
			select id, (extract(epoch from at) * 1000)::float8 as at, size, action, reason, idle, busy, target,
				lambda, reserved, min_pool as "minPool"
			from pool_log where at > now() - interval '24 hours' order by at desc limit 5000`),
		db.execute<{ size: string; idle: number; busy: number }>(sql`
			select size,
				count(*) filter (where env_id is null and state in ('creating','booting','ready'))::int as idle,
				count(*) filter (where env_id is not null)::int as busy
			from vm where state in ('creating','booting','ready','rebuilding') group by size`)
	]);
	rows.reverse(); // oldest first; the limit keeps the newest if something floods the log
	const sizes = [...new Set([...rows.map((r) => r.size), ...live.map((l) => l.size)])].sort();
	return sizes.map((size) => {
		const mine = rows.filter((r) => r.size === size);
		const now = live.find((l) => l.size === size);
		return {
			size,
			idle: now?.idle ?? 0,
			busy: now?.busy ?? 0,
			target: mine.at(-1)?.target ?? null,
			timeline: mine.map(({ at, idle, busy, target }) => ({ at, idle, busy, target })),
			decisions: mine
				.filter((r) => r.action !== 'sample')
				.slice(-50)
				.reverse()
				.map((r) => ({ ...r, text: sentence(r) }))
		};
	});
}
