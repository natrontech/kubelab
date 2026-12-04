import { catalog, exerciseById, summarize } from '#lib/server/catalog.ts';
import { recentActivity, stats } from '#lib/server/progress.ts';
import { minutesUsed, planFor } from '#lib/server/lab.ts';

export const load = async ({ locals }) => {
	const u = locals.user!;
	const [s, { plan }, used, recent] = await Promise.all([
		stats(u.id),
		planFor(u.id),
		minutesUsed(u.id),
		recentActivity(u.id, 8)
	]);
	const courses = catalog().map((c) => ({
		...summarize(c, s.progress),
		locked: !plan.allCourses && c.level !== 'beginner'
	}));
	// Continue with the last started, unfinished exercise; else the next one in the
	// course the learner touched last; else the very first Kubernetes exercise.
	const open = recent.find((r) => !r.completedAt && exerciseById(r.exerciseId));
	const lastCourse = recent.map((r) => exerciseById(r.exerciseId)?.courseId).find(Boolean);
	const nextId =
		open?.exerciseId ??
		courses.find((c) => c.id === lastCourse && c.completed < c.total)?.next ??
		courses.find((c) => c.track === 'ckad')?.next ??
		courses[0]?.next;
	const next = nextId ? exerciseById(nextId) : undefined;
	return {
		courses,
		next: next
			? {
					id: next.id,
					title: next.title,
					minutes: next.minutes,
					course: courses.find((c) => c.id === next.courseId)?.title ?? '',
					started: Boolean(open)
				}
			: null,
		fresh: recent.length === 0,
		badges: s.badges,
		lab: { used, total: plan.hoursPerMonth * 60 },
		done: [...s.progress.values()].filter((p) => p.completedAt).length
	};
};
