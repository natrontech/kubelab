import { catalog } from '#lib/server/catalog.ts';
import { coverage } from '#lib/server/curriculum.ts';
import { pricing } from '#lib/server/marketing.ts';
import { tally } from '#lib/curriculum.ts';
import { exams } from '#lib/exams.ts';
import { plans } from '#lib/plans.ts';

const NAMES: Record<string, string> = {
	ckad: 'Certified Kubernetes Application Developer',
	cka: 'Certified Kubernetes Administrator',
	cks: 'Certified Kubernetes Security Specialist'
};

// /ckad, /cka and /cks: what the exam's curriculum asks and which exercises practice it.
// Coverage comes from content/curriculum, so the page cannot claim more than the courses hold.
export const load = ({ params }) => {
	const c = coverage(params.exam);
	const pass = pricing().pass;
	return {
		exam: {
			id: params.exam,
			short: c.exam,
			name: NAMES[params.exam],
			version: c.version,
			domains: c.domains,
			...tally(c.domains)
		},
		courses: catalog()
			.filter((x) => x.track === params.exam)
			.map((x) => ({
				id: x.id,
				title: x.title,
				summary: x.summary,
				exercises: x.exercises.length,
				free: x.level === 'beginner',
				// The Free plan opens the first exercise of a paid course (plans.ts opens()).
				taster: x.exercises[0]?.id ?? null
			})),
		practice: exams
			.filter((e) => e.track === params.exam)
			.map((e) => ({ id: e.id, title: e.title, tasks: e.tasks, minutes: e.minutes })),
		pass: {
			days: plans.pass.passDays,
			price: pass?.once ? { amount: pass.once, currency: pass.currency } : null
		},
		freeHours: plans.free.hours
	};
};
