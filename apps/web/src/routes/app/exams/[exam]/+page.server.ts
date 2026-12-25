import { error } from '@sveltejs/kit';
import { catalog } from '#lib/server/catalog.ts';
import { offers } from '#lib/server/marketing.ts';
import { planFor } from '#lib/server/lab.ts';
import { runningAttempt } from '#lib/server/exam.ts';
import { examById, examPool } from '#lib/exams.ts';

export const load = async ({ params, locals }) => {
	const e = examById(params.exam);
	if (!e) error(404, 'There is no exam with this name.');
	const u = locals.user!;
	const [{ plan }, open] = await Promise.all([planFor(u.id), runningAttempt(u.id)]);
	return {
		exam: {
			id: e.id,
			title: e.title,
			summary: e.summary,
			source: e.source,
			tasks: e.tasks,
			minutes: e.minutes,
			passMark: e.passMark,
			pool: examPool(e, catalog()).length
		},
		entitled: plan.exams,
		passPrice: offers(plan.id).pass,
		verified: u.emailVerified,
		open: open
			? { id: open.id, examId: open.examId, title: examById(open.examId)?.title }
			: null
	};
};
