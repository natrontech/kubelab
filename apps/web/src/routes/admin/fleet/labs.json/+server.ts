import { json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { quarantinedVMs, runningLabs } from '#lib/server/fleet.ts';
import { filterLabs, filterOf } from '#lib/fleet.ts';

// The fleet view as JSON, for scripts and the Operator agent (ADR 0019). Same filters as the page.
export const GET = async ({ locals, url }) => {
	requireAdmin(locals);
	const [all, quarantined] = await Promise.all([runningLabs(), quarantinedVMs()]);
	const labs = filterLabs(all, filterOf(url.searchParams));
	return json(
		{ at: Date.now(), labs, quarantined },
		{ headers: { 'cache-control': 'no-store' } }
	);
};
