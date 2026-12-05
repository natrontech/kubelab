import { error } from '@sveltejs/kit';
import { courseById } from '#lib/server/catalog.ts';

export const load = ({ params }) => {
	const c = courseById(params.id);
	if (!c || c.visibility !== 'public') error(404, 'This course does not exist.');
	return {
		course: {
			id: c.id,
			title: c.title,
			summary: c.summary,
			level: c.level,
			track: c.track ?? null,
			icon: c.icon,
			color: c.color,
			minutes: c.minutes,
			total: c.exercises.length,
			first: c.exercises[0]?.id ?? null,
			// The Free plan opens beginner courses only (plans.ts, allCourses).
			free: c.level === 'beginner'
		},
		modules: c.modules.map((m) => ({
			id: m.id,
			title: m.title,
			exercises: m.exercises.map((e) => ({
				id: e.id,
				title: e.title,
				minutes: e.minutes,
				difficulty: e.difficulty
			}))
		}))
	};
};
