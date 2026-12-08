import { requireAdmin } from '#lib/server/admin.ts';
import { CONTENT_RANGES, contentStats, type ContentRange } from '#lib/server/admin-read.ts';

// Counts only, no learner data.
export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const q = url.searchParams.get('range') ?? '30d';
	const range: ContentRange = q in CONTENT_RANGES ? (q as ContentRange) : '30d';
	return { range, ...(await contentStats(range)) };
};
