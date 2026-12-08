import { fail } from '@sveltejs/kit';
import { setLabsPaused } from '#lib/server/admin-act.ts';
import { fleet, labCap, labsPaused, pulse, requireAdmin } from '#lib/server/admin.ts';
import { trends } from '#lib/server/trends.ts';

// Aggregates only: this page never shows names or emails.
export const load = async ({ locals }) => {
	requireAdmin(locals);
	const [now, days, vms, kill] = await Promise.all([pulse(), trends(30), fleet(), labsPaused()]);
	return {
		pulse: now,
		cap: labCap(),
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
		await setLabsPaused(u.id, pause);
		return { paused: pause };
	}
};
