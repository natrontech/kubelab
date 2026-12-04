import { fail } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { setting } from '#lib/server/db/schema.ts';
import { track } from '#lib/server/events.ts';
import {
	RANGES,
	daily,
	fleet,
	kpis,
	labCap,
	labsPaused,
	period,
	requireAdmin,
	snapshot,
	type Range
} from '#lib/server/admin.ts';

// Aggregates only: this page never shows names or emails.
export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const q = url.searchParams.get('range') ?? '7d';
	const range: Range = q in RANGES ? (q as Range) : '7d';
	const p = period(range);
	const [now, before, snap, days, vms, kill] = await Promise.all([
		kpis(p.from, p.to),
		kpis(p.prevFrom, p.prevTo),
		snapshot(),
		daily(p.from),
		fleet(),
		labsPaused()
	]);
	return {
		range,
		kpis: now,
		prev: before,
		snap: { ...snap, cap: labCap() },
		days: days.map((d) => ({ ...d })),
		fleet: vms.map((r) => ({ ...r })),
		kill
	};
};

export const actions = {
	labs: async ({ locals, request }) => {
		const u = requireAdmin(locals);
		const f = await request.formData();
		const pause = f.get('pause') === 'true';
		if (
			pause &&
			String(f.get('confirm') ?? '')
				.trim()
				.toLowerCase() !== 'stop labs'
		)
			return fail(400, { error: 'Type "stop labs" to confirm.' });
		const value = { value: String(pause), updatedBy: u.id, updatedAt: new Date() };
		await db
			.insert(setting)
			.values({ key: 'labs_paused', ...value })
			.onConflictDoUpdate({ target: setting.key, set: value });
		await track(pause ? 'labs_paused' : 'labs_resumed', u.id);
		return { paused: pause };
	}
};
