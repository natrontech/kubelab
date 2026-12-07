import { json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { runningLabs } from '#lib/server/fleet.ts';
import { filterLabs, filterOf } from '#lib/fleet.ts';

// The fleet view as JSON, for scripts and the Operator agent (ADR 0019). Same filters as the page.
export const GET = async ({ locals, url }) => {
	requireAdmin(locals);
	const labs = filterLabs(await runningLabs(), filterOf(url.searchParams));
	return json({ at: Date.now(), labs }, { headers: { 'cache-control': 'no-store' } });
};
