import { error } from '@sveltejs/kit';
import { guarded, limit, requireUser } from '#lib/server/api.ts';
import { md } from '#lib/server/catalog.ts';
import { runningAttempt } from '#lib/server/exam.ts';
import { LabError } from '#lib/server/lab.ts';
import { runChecks, startExercise, useHint, viewSolution } from '#lib/server/progress.ts';

export const POST = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		const { id, index, fresh, reset } = await event.request.json();
		if (typeof id !== 'string' || id.length > 200) error(400, 'Bad exercise id.');
		// Checks and starts run scripts in the learner's VM; hints and solutions are cheap.
		const heavy = event.params.action === 'check' || event.params.action === 'start';
		limit(u.id, heavy ? 'check' : 'exercise', heavy ? 12 : 60);
		// An exam shares the lab: no setups, checks, hints or solutions until it ends.
		if (await runningAttempt(u.id))
			throw new LabError('Your exam is running. Finish it first.');
		switch (event.params.action) {
			case 'start':
				return {
					ok: true,
					held: await startExercise(u.id, id, fresh === true, reset === true)
				};
			case 'check':
				return runChecks(u.id, id);
			case 'hint':
				return { html: md(await useHint(u.id, id, Number(index))) };
			case 'solution':
				return { html: md(await viewSolution(u.id, id)) };
		}
		error(404, 'Unknown action.');
	});
