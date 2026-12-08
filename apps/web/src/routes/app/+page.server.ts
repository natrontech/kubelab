import { exerciseById, openCourses, summarize } from '#lib/server/catalog.ts';
import { issueMissingCertificates, recentActivity, stats } from '#lib/server/progress.ts';
import { activeEnv, quota } from '#lib/server/lab.ts';
import { pickNext, type Why } from '#lib/next-step.ts';
import { steps } from '#lib/path.ts';
import { FRESH_SIGN_IN, hasPasskey } from '#lib/server/auth.ts';

export const load = async ({ locals }) => {
	const u = locals.user!;
	const [s, { plan, used, total }, recent, open_, passkey, , env] = await Promise.all([
		stats(u.id),
		quota(u.id),
		recentActivity(u.id, 1),
		openCourses(u.id),
		hasPasskey(u.id),
		// A learner who finished on Free and upgraded gets the certificate here.
		issueMissingCertificates(u.id),
		activeEnv(u.id)
	]);
	const locked = (c: { level: string }) => !plan.allCourses && c.level !== 'beginner';
	const step = steps(open_);
	const courses = open_.map((c) => ({
		...summarize(c, s.progress),
		locked: locked(c),
		step: step.get(c.id) ?? null
	}));
	// A running lab holds the exercise started last: the lab card and the Continue card
	// name the same one.
	const running = env ? (recent[0]?.exerciseId ?? null) : null;
	const { pick, also } = pickNext(open_, s.progress, {
		open: (c) => !locked(c),
		// Without a finished course, learners start with Kubernetes; Linux basics is a link.
		start: open_.find((c) => c.track === 'ckad')?.id ?? null,
		running
	});
	const ex = pick ? exerciseById(pick.id) : undefined;
	const summary = courses.find((c) => c.id === pick?.course.id);
	const mi = pick?.course.modules.findIndex((m) => m.id === ex?.moduleId) ?? -1;
	const mod = pick?.course.modules[mi];
	const ei = mod?.exercises.findIndex((e) => e.id === ex?.id) ?? -1;
	// Then: the next exercise after this one that is not solved yet.
	const then = pick?.course.exercises
		.slice(pick.course.exercises.findIndex((e) => e.id === ex?.id) + 1)
		.find((e) => !s.progress.get(e.id)?.completedAt);
	const alsoEx = also ? exerciseById(also.id) : undefined;
	const titleOf = (id: string) => courses.find((c) => c.id === id)?.title;
	const why = (w: Why) => ('at' in w ? { ...w, at: w.at.toISOString() } : w);
	return {
		courses,
		// The course the Continue card points into: its card is marked on the grid.
		current: pick?.course.id ?? null,
		next:
			ex && pick && summary && mod
				? {
						id: ex.id,
						title: ex.title,
						minutes: ex.minutes,
						course: summary.title,
						module: { title: mod.title, n: mi + 1, of: pick.course.modules.length },
						n: ei + 1,
						of: mod.exercises.length,
						then: then?.title ?? null,
						why: why(pick.why),
						done: summary.completed,
						total: summary.total,
						mods: summary.mods
					}
				: null,
		// Started outside the current course in the last two weeks: offered beside the card.
		also:
			also && alsoEx
				? {
						id: also.id,
						title: alsoEx.title,
						course: also.course.title,
						at: also.at.toISOString(),
						after:
							also.course.after
								.filter((a) => {
									const c = courses.find((x) => x.id === a);
									return c && c.completed < c.total;
								})
								.map(titleOf)[0] ?? null
					}
				: null,
		fresh: s.progress.size === 0,
		// Right after a sign-in by code, link or GitHub: adding a passkey needs one anyway.
		passkeyPrompt:
			!passkey && Date.now() - new Date(locals.session!.createdAt).getTime() < FRESH_SIGN_IN,
		// Nothing left on this plan: the dashboard offers the locked courses instead.
		locked: courses.filter((c) => c.locked && c.completed < c.total).length,
		badges: s.badges,
		streakToday: s.today,
		lab: { used, total },
		// A running lab uses hours: the dashboard shows it with a way back and a Stop.
		running: env
			? {
					exercise: running ?? pick?.id ?? null,
					title: exerciseById(running ?? pick?.id ?? '')?.title ?? null
				}
			: null,
		done: [...s.progress.values()].filter((p) => p.completedAt).length
	};
};
