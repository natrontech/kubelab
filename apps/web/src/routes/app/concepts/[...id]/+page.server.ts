import { error } from '@sveltejs/kit';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { exerciseProgress } from '#lib/server/db/schema.ts';
import { courseById, mayOpen } from '#lib/server/catalog.ts';
import { selfStudy } from '#lib/slides/decks.ts';

// The concept cards of one chapter. Reading them needs no lab.
export const load = async ({ params, locals }) => {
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
	return {
		course: { id: course.id, title: course.title, icon: course.icon, color: course.color },
		module: { id: mod.id, title: mod.title },
		exercises: mod.exercises.length,
		// Back to where the learner left off: the first exercise not solved yet.
		next: (mod.exercises.find((e) => !solved.has(e.id)) ?? mod.exercises[0]).id,
		started: solved.size > 0
	};
};
