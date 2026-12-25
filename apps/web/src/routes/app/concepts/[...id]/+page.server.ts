import { error } from '@sveltejs/kit';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { exerciseProgress } from '#lib/server/db/schema.ts';
import { courseById, mayOpen } from '#lib/server/catalog.ts';
import { selfStudy } from '#lib/slides/decks.ts';
import { planFor } from '#lib/server/lab.ts';
import { narrowFor } from '#lib/server/marketing.ts';
import { opens } from '#lib/plans.ts';

// The concept cards of one chapter. Reading them needs no lab.
export const load = async ({ params, locals, cookies, url }) => {
	const course = courseById(params.id.split('/')[0]);
	const mod = course?.modules.find((m) => m.id === params.id);
	if (!course || !mod || !selfStudy.has(mod.id) || !(await mayOpen(locals.user!.id, course.id)))
		error(404, 'These concepts do not exist or are no longer open to you.');
	const done = await db
		.select({ id: exerciseProgress.exerciseId })
		.from(exerciseProgress)
		.where(
			and(
				eq(exerciseProgress.userId, locals.user!.id),
				inArray(
					exerciseProgress.exerciseId,
					mod.exercises.map((e) => e.id)
				),
				isNotNull(exerciseProgress.completedAt)
			)
		);
	const solved = new Set(done.map((d) => d.id));
	// The first exercise of a chapter sends here only once (learn/[...id]/+page.server.ts).
	const seen = new Set((cookies.get('concepts') ?? '').split(' ').filter(Boolean));
	seen.add(mod.id);
	cookies.set('concepts', [...seen].join(' '), {
		path: '/app',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 365 * 24 * 3600
	});
	// Opened from inside the lab: the cards lead back to that exercise.
	const from = mod.exercises.find((e) => e.id === url.searchParams.get('from'))?.id;
	// Back to where the learner left off: the first exercise not solved yet.
	const next = from ?? (mod.exercises.find((e) => !solved.has(e.id)) ?? mod.exercises[0]).id;
	// The plan shuts this module's exercises: the cards lead to the course page, not a bounce.
	const { plan } = await planFor(locals.user!.id);
	const shut = !opens(plan, course, next, narrowFor(locals.user));
	return {
		course: { id: course.id, title: course.title, icon: course.icon, color: course.color },
		module: { id: mod.id, title: mod.title },
		exercises: mod.exercises.length,
		fromLab: Boolean(from),
		next,
		shut,
		started: solved.size > 0
	};
};
