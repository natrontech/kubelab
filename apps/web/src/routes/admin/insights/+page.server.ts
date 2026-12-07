import { requireAdmin } from '#lib/server/admin.ts';
import { insights } from '#lib/server/insights.ts';
import { parseRange } from '#lib/insights.ts';

// Aggregates only: this page never shows a learner.
export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const range = parseRange(url.searchParams.get('range'));
	return { range, ...(await insights(range)) };
};
