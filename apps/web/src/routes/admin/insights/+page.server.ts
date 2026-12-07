import { requireAdmin } from '#lib/server/admin.ts';
import { courseById, exerciseById } from '#lib/server/catalog.ts';
import { insights } from '#lib/server/insights.ts';
import { parseRange } from '#lib/insights.ts';

// Aggregates only: this page never shows a learner.
export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const range = parseRange(url.searchParams.get('range'));
	const { stuck, ...rest } = await insights(range);
	// Removed exercises keep their id as the title.
	const named = <T extends { exercise: string }>(rows: T[]) =>
		rows.map((r) => {
			const ex = exerciseById(r.exercise);
			return {
				...r,
				title: ex?.title ?? r.exercise,
				course: (ex && courseById(ex.courseId)?.title) ?? ''
			};
		});
	return {
		range,
		...rest,
		stuck: {
			unfinished: named(stuck.unfinished),
			runs: named(stuck.runs),
			abandoned: named(stuck.abandoned)
		}
	};
};
