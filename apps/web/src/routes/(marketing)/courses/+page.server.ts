import { facts } from '#lib/server/marketing.ts';
import { courseById } from '#lib/server/catalog.ts';
import { stats } from '#lib/server/progress.ts';

// Signed-in learners see their progress on each course. Nothing caches this page.
export const load = async ({ locals }) => {
	const f = facts();
	if (!locals.user) return { facts: f, solved: null };
	const { progress } = await stats(locals.user.id);
	const solved: Record<string, number> = {};
	for (const c of f.courses)
		solved[c.id] =
			courseById(c.id)?.exercises.filter((e) => progress.get(e.id)?.completedAt).length ?? 0;
	return { facts: f, solved };
};
