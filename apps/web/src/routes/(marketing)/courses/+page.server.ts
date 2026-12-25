import { facts, narrowFor } from '#lib/server/marketing.ts';
import { lockedCourse, plans } from '#lib/plans.ts';
import { courseById } from '#lib/server/catalog.ts';
import { stats } from '#lib/server/progress.ts';

// Signed-in learners see their progress on each course. Nothing caches this page.
export const load = async ({ locals }) => {
	const f = facts();
	// Courses Free leaves partly shut for this visitor or account (opens() in plans.ts).
	const narrow = narrowFor(locals.user);
	// false, or the modules Free opens (0 under the old rule, where a taster opens).
	const locked = Object.fromEntries(
		f.courses.map((c) => {
			const full = courseById(c.id);
			return [
				c.id,
				Boolean(full && lockedCourse(plans.free, full, narrow)) && (narrow ? full!.free : 0)
			];
		})
	);
	if (!locals.user) return { facts: f, locked, solved: null };
	const { progress } = await stats(locals.user.id);
	const solved: Record<string, number> = {};
	for (const c of f.courses)
		solved[c.id] =
			courseById(c.id)?.exercises.filter((e) => progress.get(e.id)?.completedAt).length ?? 0;
	return { facts: f, locked, solved };
};
