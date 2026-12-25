import { catalog } from '#lib/server/catalog.ts';
import { offers } from '#lib/server/marketing.ts';
import { planFor } from '#lib/server/lab.ts';
import { listAttempts } from '#lib/server/exam.ts';
import { examById, examPool, exams } from '#lib/exams.ts';

export const load = async ({ locals }) => {
	const u = locals.user!;
	const [{ plan }, attempts] = await Promise.all([planFor(u.id), listAttempts(u.id)]);
	const open = attempts.find((a) => a.state === 'active');
	return {
		entitled: plan.exams,
		passPrice: offers(plan.id).pass,
		exams: exams.map((e) => ({
			id: e.id,
			title: e.title,
			summary: e.summary,
			source: e.source,
			tasks: e.tasks,
			minutes: e.minutes,
			passMark: e.passMark,
			pool: examPool(e, catalog()).length
		})),
		open: open ? { id: open.id, examId: open.examId } : null,
		attempts: attempts.map((a) => ({
			id: a.id,
			examId: a.examId,
			title: examById(a.examId)?.title ?? a.examId,
			state: a.state,
			startedAt: a.startedAt,
			score: a.score,
			passed: a.passed
		}))
	};
};
