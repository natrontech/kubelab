import { courseById, exerciseById, openCourses, summarize } from '#lib/server/catalog.ts';
import { issueMissingCertificates, recentActivity, stats } from '#lib/server/progress.ts';
import { activeEnv, planFor, wallOffers } from '#lib/server/lab.ts';
import { fail } from '@sveltejs/kit';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { subscription, userPref } from '#lib/server/db/schema.ts';
import { dismissedIn } from '#lib/server/events.ts';
import { GOALS, isGoal, pickNext, plan, type Goal, type Why } from '#lib/next-step.ts';
import { exams } from '#lib/exams.ts';
import { coverage } from '#lib/server/curriculum.ts';
import { practiced } from '#lib/curriculum.ts';
import { steps } from '#lib/path.ts';
import { FRESH_SIGN_IN, hasPasskey } from '#lib/server/auth.ts';
import { narrowFor } from '#lib/server/marketing.ts';
import type { Course } from '#lib/server/content.ts';
import { lockedCourse, opens } from '#lib/plans.ts';

export const load = async ({ locals }) => {
	const u = locals.user!;
	const [s, { plan: sub }, recent, open_, passkey, , env, [pref], [week]] = await Promise.all([
		stats(u.id),
		planFor(u.id),
		recentActivity(u.id, 1),
		openCourses(u.id),
		hasPasskey(u.id),
		// A learner who finished on Free and upgraded gets the certificate here.
		issueMissingCertificates(u.id),
		activeEnv(u.id),
		db.select({ o: userPref.onboarding }).from(userPref).where(eq(userPref.userId, u.id)),
		// The learner's last paid Week Pass, queued ones included: the ending and ended cards.
		db
			.select({ id: subscription.id, end: subscription.currentPeriodEnd })
			.from(subscription)
			.where(
				and(
					eq(subscription.userId, u.id),
					eq(subscription.plan, 'week'),
					eq(subscription.status, 'paid')
				)
			)
			.orderBy(desc(subscription.currentPeriodEnd))
			.limit(1)
	]);
	const offer = await wallOffers(u.id, sub.id);
	// The cards offer another week only where checkout sells one (no refunded Week Pass).
	const prices = sub.id === 'free' ? offer : week ? await wallOffers(u.id, 'free') : offer;
	const dismissed = dismissedIn(pref?.o);
	const left = week ? week.end.getTime() - Date.now() : 0;
	const DAY = 86_400_000;
	// In-app only: the last 2 days of a Week Pass, until dismissed; once after it ended, on Free.
	const weekCard = !week
		? null
		: sub.id === 'week' && left > 0 && left <= 2 * DAY && !dismissed.includes('week_ending')
			? { kind: 'ending' as const, id: week.id, end: week.end, prices }
			: sub.id === 'free' &&
				  left <= 0 &&
				  left > -30 * DAY &&
				  !dismissed.includes(`week_ended:${week.id}`)
				? { kind: 'ended' as const, id: week.id, end: week.end, prices }
				: null;
	const narrow = narrowFor(u);
	const may = (c: Course, id: string) => opens(sub, c, id, narrow);
	// A course the plan does not let the learner start. Narrowed Free starts every course and
	// walls inside it: the Continue card shows that wall (pick.locked).
	const locked = (c: Course) =>
		narrow ? !c.exercises.some((e) => may(c, e.id)) : lockedCourse(sub, c);
	const step = steps(open_);
	// The goal from the question on this page: absent until asked, null when skipped.
	const answers = (pref?.o ?? {}) as { goal?: string | null };
	const goal = isGoal(answers.goal) ? answers.goal : null;
	const planned = goal ? plan(open_, goal, step) : [];
	// Narrowed Free: the course starts free and walls inside. The cards name the free part.
	const partly = (c: Course) => narrow && !locked(c) && lockedCourse(sub, c, narrow);
	const courses = open_.map((c) => ({
		...summarize(c, s.progress, (id) => may(c, id)),
		locked: locked(c),
		partly: partly(c) ? c.free : 0,
		step: step.get(c.id) ?? null
	}));
	// A running lab holds the exercise started last: the lab card and the Continue card
	// name the same one.
	const running = env ? (recent[0]?.exerciseId ?? null) : null;
	const { pick, also } = pickNext(open_, s.progress, {
		open: (c) => !locked(c),
		// Without a finished course, learners start with Kubernetes; Linux basics is a link.
		start: open_.find((c) => c.track === 'ckad')?.id ?? null,
		running,
		plan: goal ? planned.map((c) => c.id) : undefined,
		opens: may
	});
	const solvedAny = [...s.progress.values()].some((p) => p.completedAt);
	// Each goal's size for the question, and whether an exercise already started is part of it.
	const startedIds = [...s.progress].filter(([, p]) => !p.completedAt).map(([id]) => id);
	const goals = (Object.keys(GOALS) as Goal[]).map((g) => {
		const cs = plan(open_, g, step);
		const mine = cs.flatMap((c) => c.exercises).find((e) => startedIds.includes(e.id));
		return {
			id: g,
			courses: cs.length,
			exercises: cs.reduce((n, c) => n + c.exercises.length, 0),
			pro: cs.filter((c) => locked(c) || partly(c)).length,
			started: mine ? (exerciseById(mine.id)?.title ?? null) : null
		};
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
		goal,
		// Asked once, before the first solve. Skipping stores null and the default start stays.
		ask: !('goal' in answers) && !solvedAny,
		goals,
		plan: goal
			? {
					courses: planned.map((c) => c.id),
					exam:
						exams
							.filter((e) => e.track === goal)
							.map(({ id, title, tasks, minutes }) => ({
								id,
								title,
								tasks,
								minutes
							}))[0] ?? null
				}
			: null,
		// The exam's topics by domain: where work is missing, in the exam's own terms.
		topics:
			goal && GOALS[goal].exam
				? topicsFor(
						goal,
						(id) => !!s.progress.get(id)?.completedAt,
						(id) => {
							const c = courseById(exerciseById(id)?.courseId ?? '');
							return Boolean(c && may(c, id));
						}
					)
				: null,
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
						then: pick.locked ? null : (then?.title ?? null),
						// The plan shuts it: the card shows the wall, not a link that bounces.
						locked: pick.locked,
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
		offer,
		weekCard,
		narrow,
		// Right after a sign-in by code, link or GitHub: adding a passkey needs one anyway.
		passkeyPrompt:
			!passkey && Date.now() - new Date(locals.session!.createdAt).getTime() < FRESH_SIGN_IN,
		// Nothing left on this plan: the dashboard offers the locked courses instead.
		locked: courses.filter((c) => c.locked && c.completed < c.total).length,
		badges: s.badges,
		streakToday: s.today,
		// The lab card leads back to it. The lab itself comes with the layout.
		running: env
			? {
					id: running ?? pick?.id ?? null,
					title: exerciseById(running ?? pick?.id ?? '')?.title ?? null
				}
			: null,
		done: [...s.progress.values()].filter((p) => p.completedAt).length
	};
};

function topicsFor(exam: Goal, solved: (id: string) => boolean, may: (id: string) => boolean) {
	return practiced(coverage(exam).domains, solved, may);
}

export const actions = {
	goal: async ({ request, locals }) => {
		const g = (await request.formData()).get('goal');
		// '' clears a goal, 'skip' answers the first question without one.
		if (g !== '' && g !== 'skip' && !isGoal(g))
			return fail(400, { goalError: 'Pick one of the goals.' });
		const goal = isGoal(g) ? g : null;
		const onboarding = { goal };
		// Merged: onboarding also keeps the offers the learner dismissed (events.ts).
		await db
			.insert(userPref)
			.values({ userId: locals.user!.id, onboarding })
			.onConflictDoUpdate({
				target: userPref.userId,
				set: {
					onboarding: sql`coalesce(${userPref.onboarding}, '{}'::jsonb) || ${JSON.stringify(onboarding)}::jsonb`,
					updatedAt: new Date()
				}
			});
		return { goalSaved: goal, skipped: g === 'skip' };
	}
};
