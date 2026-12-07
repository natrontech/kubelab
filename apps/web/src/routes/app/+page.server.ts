import { exerciseById, openCourses, summarize } from '#lib/server/catalog.ts';
import { issueMissingCertificates, recentActivity, stats } from '#lib/server/progress.ts';
import { activeEnv, quota } from '#lib/server/lab.ts';
import { nextCourse } from '#lib/path.ts';
import { FRESH_SIGN_IN, hasPasskey } from '#lib/server/auth.ts';

export const load = async ({ locals }) => {
	const u = locals.user!;
	const [s, { plan, used, total }, recent, open_, passkey, , env] = await Promise.all([
		stats(u.id),
		quota(u.id),
		recentActivity(u.id, 8),
		openCourses(u.id),
		hasPasskey(u.id),
		// A learner who finished on Free and upgraded gets the certificate here.
		issueMissingCertificates(u.id),
		activeEnv(u.id)
	]);
	const courses = open_.map((c) => ({
		...summarize(c, s.progress),
		locked: !plan.allCourses && c.level !== 'beginner'
	}));
	// Continue with the last started, unfinished exercise; else the next one in the
	// course the learner touched last; else the next course on the learning path; else
	// the very first Kubernetes exercise.
	const path = nextCourse(courses);
	// Only courses the plan opens and the learner has not finished: a locked one would start
	// a lab that cannot set up, a finished one would offer an exercise already done.
	const usable = courses.filter((c) => !c.locked && c.completed < c.total);
	const courseOf = (id: string) => exerciseById(id)?.courseId;
	const open = recent.find(
		(r) => !r.completedAt && usable.some((c) => c.id === courseOf(r.exerciseId))
	);
	const lastCourse = recent.map((r) => courseOf(r.exerciseId)).find(Boolean);
	const nextId =
		open?.exerciseId ??
		usable.find((c) => c.id === lastCourse && c.completed < c.total)?.next ??
		usable.find((c) => c.id === path?.id)?.next ??
		usable.find((c) => c.track === 'ckad')?.next ??
		usable[0]?.next;
	const next = nextId ? exerciseById(nextId) : undefined;
	const nextCourse_ = courses.find((c) => c.id === next?.courseId);
	return {
		courses,
		path: path?.id ?? null,
		next: next
			? {
					id: next.id,
					title: next.title,
					minutes: next.minutes,
					course: nextCourse_?.title ?? '',
					done: nextCourse_?.completed ?? 0,
					total: nextCourse_?.total ?? 0,
					started: Boolean(open)
				}
			: null,
		fresh: recent.length === 0,
		// Right after a sign-in by code, link or GitHub: adding a passkey needs one anyway.
		passkeyPrompt:
			!passkey && Date.now() - new Date(locals.session!.createdAt).getTime() < FRESH_SIGN_IN,
		// Nothing left on this plan: the dashboard offers the locked courses instead.
		locked: courses.filter((c) => c.locked && c.completed < c.total).length,
		badges: s.badges,
		streakToday: s.today,
		lab: { used, total },
		// A running lab uses hours: the dashboard shows it with a way back and a Stop.
		running: env ? { exercise: recent[0]?.exerciseId ?? nextId ?? null } : null,
		done: [...s.progress.values()].filter((p) => p.completedAt).length
	};
};
