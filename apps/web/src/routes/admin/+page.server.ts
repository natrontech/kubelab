import { fail } from '@sveltejs/kit';
import { LAB_HOUR_PRICE } from '$app/env/private';
import { setLabsPaused } from '#lib/server/admin-act.ts';
import {
	RANGES,
	daily,
	fleet,
	labCap,
	labsPaused,
	period,
	pulse,
	requireAdmin,
	vmHours,
	type Range
} from '#lib/server/admin.ts';
import { costView } from '#lib/costs.ts';

// Aggregates only: this page never shows names or emails.
export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const q = url.searchParams.get('range') ?? '7d';
	const range: Range = q in RANGES ? (q as Range) : '7d';
	const [now, days, vms, kill, hours] = await Promise.all([
		pulse(),
		daily(period(range).from),
		fleet(),
		labsPaused(),
		vmHours()
	]);
	return {
		range,
		pulse: now,
		cap: labCap(),
		days: days.map((d) => ({ ...d })),
		fleet: vms.map((r) => ({ ...r })),
		kill,
		costs: costView(
			hours.map((r) => ({ ...r })),
			LAB_HOUR_PRICE
		)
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
		await setLabsPaused(u.id, pause);
		return { paused: pause };
	}
};
