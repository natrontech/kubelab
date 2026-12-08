import { error } from '@sveltejs/kit';
import { courseById, exerciseById, md } from '#lib/server/catalog.ts';
import { renderExercise, type Exercise } from '#lib/server/content.ts';
import { firstParagraph } from '#lib/seo.ts';

// The task text of one public exercise, for search and sharing.
// Never the checks, hints or solution: those stay in the lab.
export const load = ({ params }) => {
	const c = courseById(params.id);
	const e = exerciseById(`${params.id}/${params.module}/${params.exercise}`);
	if (!c || c.visibility !== 'public' || !e || e.courseId !== c.id)
		error(404, 'This exercise does not exist.');
	// One fixed seed, so every visitor sees the same names. A learner's lab draws its own.
	const readme = renderExercise(e, 'public').readme;
	const i = c.exercises.indexOf(e);
	const link = (x?: Exercise) => (x ? { id: x.id, title: x.title } : null);
	return {
		course: {
			id: c.id,
			title: c.title,
			track: c.track ?? null,
			free: c.level === 'beginner',
			first: c.exercises[0].id
		},
		module: c.modules.find((m) => m.id === e.moduleId)?.title ?? '',
		exercise: {
			id: e.id,
			title: e.title,
			difficulty: e.difficulty,
			minutes: e.minutes,
			linux: e.topology === 'linux',
			objectives: e.objectives,
			summary: firstParagraph(readme, 110),
			html: md(readme)
		},
		index: i + 1,
		total: c.exercises.length,
		prev: link(c.exercises[i - 1]),
		next: link(c.exercises[i + 1])
	};
};
