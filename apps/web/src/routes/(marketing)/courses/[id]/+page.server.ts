import { error } from '@sveltejs/kit';
import { courseById } from '#lib/server/catalog.ts';
import { narrowFor } from '#lib/server/marketing.ts';
import { lockedCourse, opens, plans } from '#lib/plans.ts';

export const load = ({ params, locals }) => {
	const c = courseById(params.id);
	if (!c || c.visibility !== 'public') error(404, 'This course does not exist.');
	// What Free opens for this visitor or account (opens() in plans.ts).
	const narrow = narrowFor(locals.user);
	return {
		narrow,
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
			// Every exercise opens on Free: the course is free.
			free: !lockedCourse(plans.free, c, narrow),
			freeModules: c.free
		},
		modules: c.modules.map((m) => ({
			id: m.id,
			title: m.title,
			free: m.exercises.every((e) => opens(plans.free, c, e.id, narrow)),
			exercises: m.exercises.map((e) => ({
				id: e.id,
				title: e.title,
				minutes: e.minutes,
				difficulty: e.difficulty
			}))
		}))
	};
};
