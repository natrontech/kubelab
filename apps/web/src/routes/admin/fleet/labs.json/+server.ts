import { json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { labFlags, quarantinedVMs, runningLabs } from '#lib/server/fleet.ts';
import { filterLabs, filterOf } from '#lib/fleet.ts';

// The fleet view as JSON, for scripts and the Operator agent (ADR 0019). Same filters as the page.
// Flags leave out the refused names, the longest learner text here (ADR 0021). Names and emails
// of accounts are learner text too.
export const GET = async ({ locals, url }) => {
	requireAdmin(locals);
	const [all, quarantined, flags] = await Promise.all([
		runningLabs(),
		quarantinedVMs(),
		labFlags()
	]);
	const labs = filterLabs(all, filterOf(url.searchParams));
	return json(
		{
			at: Date.now(),
			labs,
			quarantined,
			flags: flags.map((f) => ({ ...f, names: undefined }))
		},
		{ headers: { 'cache-control': 'no-store' } }
	);
};
