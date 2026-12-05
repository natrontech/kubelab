import { error, redirect } from '@sveltejs/kit';
import { exerciseById } from '#lib/server/catalog.ts';
import { attemptWithTasks } from '#lib/server/exam.ts';
import type { CheckResult } from '#lib/server/progress.ts';
import { examById } from '#lib/exams.ts';

export const load = async ({ params, locals }) => {
	const got = await attemptWithTasks(locals.user!.id, params.attempt);
	if (!got || got.attempt.examId !== params.exam) error(404, 'This exam attempt does not exist.');
	const { attempt: a, tasks } = got;
	if (a.state === 'active') redirect(303, `/app/exams/${a.examId}/${a.id}`);
	const def = examById(a.examId);
	return {
		exam: { id: a.examId, title: def?.title ?? 'Practice exam', passMark: def?.passMark ?? 0 },
		attempt: {
			id: a.id,
			state: a.state,
			score: a.score ?? 0,
			passed: Boolean(a.passed),
			startedAt: a.startedAt,
			minutes: Math.max(
				1,
				Math.round(
					((a.finishedAt ?? a.deadlineAt).getTime() - a.startedAt.getTime()) / 60_000
				)
			)
		},
		tasks: tasks.map((t) => ({
			position: t.position,
			exerciseId: t.exerciseId,
			title: exerciseById(t.exerciseId)?.title ?? t.exerciseId,
			checked: Boolean(t.checkedAt),
			passed: t.checksPassed,
			total: t.checksTotal,
			results: (t.results as CheckResult[] | null) ?? []
		}))
	};
};
