import { error } from '@sveltejs/kit';
import { guarded, requireUser } from '#lib/server/api.ts';
import { checkTask, finishExam, flagTask, prepareTask, startExam } from '#lib/server/exam.ts';

export const POST = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		const body = await event.request.json().catch(() => ({}));
		if (event.params.action === 'start') {
			if (typeof body.exam !== 'string' || body.exam.length > 50) error(400, 'Bad exam id.');
			return startExam(u.id, body.exam);
		}
		const { attempt, position } = body;
		if (typeof attempt !== 'string' || attempt.length > 50) error(400, 'Bad attempt id.');
		if (event.params.action === 'finish') {
			const a = await finishExam(u.id, attempt);
			return { state: a.state, score: a.score, passed: a.passed };
		}
		if (!Number.isInteger(position) || position < 1 || position > 100) error(400, 'Bad task.');
		switch (event.params.action) {
			case 'flag':
				await flagTask(u.id, attempt, position, body.flagged === true);
				return { ok: true };
			case 'setup':
				await prepareTask(u.id, attempt, position);
				return { ok: true };
			case 'check':
				// The result stays on the server until the exam ends.
				await checkTask(u.id, attempt, position);
				return { ok: true };
		}
		error(404, 'Unknown action.');
	});
