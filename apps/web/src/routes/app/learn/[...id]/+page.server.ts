import { error, redirect } from '@sveltejs/kit';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { environment, exerciseProgress } from '#lib/server/db/schema.ts';
import {
	courseById,
	exerciseById,
	following,
	mayOpen,
	md,
	neighbours,
	publicExercise
} from '#lib/server/catalog.ts';
import { playerWorkshop } from '#lib/server/workshop.ts';
import { explanation, renderExercise } from '#lib/server/content.ts';
import { runningAttempt } from '#lib/server/exam.ts';
import { planFor, wallOffers } from '#lib/server/lab.ts';
import { exerciseStats } from '#lib/server/progress.ts';
import { opens } from '#lib/plans.ts';
import { paywall, wallsDismissed } from '#lib/server/events.ts';
import { narrowFor } from '#lib/server/marketing.ts';
import { selfStudy } from '#lib/slides/decks.ts';

export const load = async ({ params, locals, cookies }) => {
	const ex = exerciseById(params.id);
	if (!ex || !(await mayOpen(locals.user!.id, ex.courseId)))
		error(404, 'This exercise does not exist or is no longer open to you.');
	// No exercises, hints or solutions while an exam runs.
	const exam = await runningAttempt(locals.user!.id);
	if (exam) redirect(303, `/app/exams/${exam.examId}/${exam.id}`);
	const course = courseById(ex.courseId)!;
	// A link can lead here from the public pages: the course page offers Pro instead of
	// a lab that boots and then cannot set up (workable() in progress.ts).
	const { plan } = await planFor(locals.user!.id);
	const narrow = narrowFor(locals.user);
	if (!opens(plan, course, ex.id, narrow)) {
		// Recorded here, as the page never renders. Links in the app avoid locked exercises,
		// so a hover preload rarely lands here.
		if (!locals.session?.impersonatedBy)
			await paywall(locals.user!.id, 'locked_exercise', course.id);
		redirect(303, `/app/courses/${course.id}`);
	}
	const mod = course.modules.find((m) => m.id === ex.moduleId);
	const nav = neighbours(ex);
	const nextLocked = Boolean(nav.next && !opens(plan, course, nav.next, narrow));
	// One query for the whole course: the outline and this exercise's own progress.
	const rows = await db
		.select()
		.from(exerciseProgress)
		.where(
			and(
				eq(exerciseProgress.userId, locals.user!.id),
				inArray(
					exerciseProgress.exerciseId,
					course.exercises.map((e) => e.id)
				)
			)
		);
	// A new chapter starts with its concept cards, once. Workshop members hear them from their teacher.
	if (
		mod &&
		selfStudy.has(mod.id) &&
		mod.exercises[0]?.id === ex.id &&
		!rows.some((r) => mod.exercises.some((e) => e.id === r.exerciseId)) &&
		!(cookies.get('concepts') ?? '').split(' ').includes(mod.id) &&
		!(await playerWorkshop(locals.user!.id, ex.id))
	)
		redirect(303, `/app/concepts/${mod.id}`);
	const progress = rows.find((r) => r.exerciseId === ex.id);
	const rendered = renderExercise(ex, locals.user!.id);
	const [anyDone] = await db
		.select({ id: exerciseProgress.exerciseId })
		.from(exerciseProgress)
		.where(
			and(
				eq(exerciseProgress.userId, locals.user!.id),
				isNotNull(exerciseProgress.completedAt)
			)
		)
		.limit(1);
	// A lab that ran is saved when it stops: only then Start fresh has something to delete.
	const [ran] = await db
		.select({ id: environment.id })
		.from(environment)
		.where(and(eq(environment.userId, locals.user!.id), isNotNull(environment.readyAt)))
		.limit(1);
	return {
		exercise: publicExercise(ex, locals.user!.id),
		course: { id: course.id, title: course.title, icon: course.icon, color: course.color },
		module: mod?.title ?? '',
		// The chapter whose concept cards the task links back to.
		concepts: mod && selfStudy.has(mod.id) ? mod.id : null,
		// Every module of the course: the breadcrumb's dropdown shows where this exercise sits.
		outline: course.modules.map((m) => ({
			id: m.id,
			title: m.title,
			exercises: m.exercises.map((e) => {
				const p = rows.find((r) => r.exerciseId === e.id);
				return {
					id: e.id,
					title: e.title,
					minutes: e.minutes,
					status: p?.completedAt ? 'done' : p ? 'started' : 'new',
					// Free opens only part of some courses (opens() in plans.ts).
					locked: !opens(plan, course, e.id, narrow)
				} as const;
			})
		})),
		nav,
		// Free: the taster of a course above beginner, or the free modules, end at a wall.
		nextLocked,
		narrow,
		// The chapter the wall names, and what it offers: the Week Pass on Free, Pro monthly.
		nextChapter: nextLocked
			? (course.modules.find((m) => m.exercises.some((e) => e.id === nav.next))?.title ??
				null)
			: null,
		// Also for the out-of-hours wall, which any exercise can show.
		offer: await wallOffers(locals.user!.id, plan.id),
		weekDismissed:
			nextLocked && (await wallsDismissed(locals.user!.id)).includes('chapter_end'),
		stats: progress?.completedAt ? await exerciseStats(locals.user!.id, ex.id) : null,
		// The last exercise points to the next course on the learning path.
		nextCourse: nav.next ? null : ((await following(locals.user!.id, course.id))[0] ?? null),
		progress: progress
			? {
					completed: Boolean(progress.completedAt),
					checksPassed: progress.checksPassed,
					hintsUsed: progress.hintsUsed,
					solutionViewed: progress.solutionViewed,
					xp: progress.xp
				}
			: null,
		// Hints and the solution the learner already opened stay visible.
		hints: rendered.hints.slice(0, progress?.hintsUsed ?? 0).map(md),
		solution: progress?.solutionViewed ? md(rendered.solution) : '',
		why: progress?.completedAt ? md(explanation(rendered.solution)) : '',
		firstLab: !anyDone,
		savedLab: Boolean(ran),
		verified: locals.user!.emailVerified,
		// Broadcast banner and "Ask trainer" for workshop participants.
		workshop: await playerWorkshop(locals.user!.id, ex.id)
	};
};
