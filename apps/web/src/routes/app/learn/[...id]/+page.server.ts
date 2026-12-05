import { error, redirect } from '@sveltejs/kit';
import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { exerciseProgress } from '#lib/server/db/schema.ts';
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
import { renderExercise } from '#lib/server/content.ts';
import { runningAttempt } from '#lib/server/exam.ts';

export const load = async ({ params, locals }) => {
	const ex = exerciseById(params.id);
	if (!ex || !(await mayOpen(locals.user!.id, ex.courseId)))
		error(404, 'This exercise does not exist.');
	// No exercises, hints or solutions while an exam runs.
	const exam = await runningAttempt(locals.user!.id);
	if (exam) redirect(303, `/app/exams/${exam.examId}/${exam.id}`);
	const [progress] = await db
		.select()
		.from(exerciseProgress)
		.where(
			and(
				eq(exerciseProgress.userId, locals.user!.id),
				eq(exerciseProgress.exerciseId, ex.id)
			)
		);
	const course = courseById(ex.courseId)!;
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
	return {
		exercise: publicExercise(ex, locals.user!.id),
		course: { id: course.id, title: course.title, icon: course.icon, color: course.color },
		module: course.modules.find((m) => m.id === ex.moduleId)?.title ?? '',
		nav: neighbours(ex),
		// The last exercise points to the next course on the learning path.
		nextCourse: neighbours(ex).next
			? null
			: ((await following(locals.user!.id, course.id))[0] ?? null),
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
		firstLab: !anyDone,
		verified: locals.user!.emailVerified,
		// Broadcast banner and "Ask trainer" for workshop participants.
		workshop: await playerWorkshop(locals.user!.id, ex.id)
	};
};
