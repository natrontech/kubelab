import { error, redirect } from '@sveltejs/kit';
import { exerciseById, md } from '#lib/server/catalog.ts';
import { renderExercise } from '#lib/server/content.ts';
import { attemptWithTasks } from '#lib/server/exam.ts';
import { examById } from '#lib/exams.ts';

export const load = async ({ params, locals }) => {
	const got = await attemptWithTasks(locals.user!.id, params.attempt);
	if (!got || got.attempt.examId !== params.exam) error(404, 'This exam attempt does not exist.');
	const { attempt: a, tasks } = got;
	if (a.state !== 'active') redirect(303, `/app/exams/${a.examId}/${a.id}/result`);
	return {
		exam: { id: a.examId, title: examById(a.examId)?.title ?? 'Practice exam' },
		attempt: { id: a.id, deadlineAt: a.deadlineAt.toISOString() },
		// The countdown follows the server's clock, not the browser's.
		serverNow: Date.now(),
		// Only what the learner may see: no exercise ids, check names, hints or solutions.
		tasks: tasks.map((t) => {
			const ex = exerciseById(t.exerciseId);
			return {
				position: t.position,
				title: ex?.title ?? 'This task is no longer available',
				html: ex ? md(renderExercise(ex, a.id).readme) : '',
				flagged: t.flagged,
				prepared: Boolean(t.preparedAt)
			};
		}),
		verified: locals.user!.emailVerified
	};
};
