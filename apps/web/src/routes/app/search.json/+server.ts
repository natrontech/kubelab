import { json } from '@sveltejs/kit';
import { openCourses } from '#lib/server/catalog.ts';
import { stats } from '#lib/server/progress.ts';
import { planFor } from '#lib/server/lab.ts';
import { norm, type Hit } from '#lib/search.ts';
import { track } from '#lib/server/events.ts';
import { narrowFor } from '#lib/server/marketing.ts';
import { lockedCourse, opens } from '#lib/plans.ts';

// The search index for the palette (SearchPalette.svelte): every course and exercise
// this learner may open, with done and locked. About 30 kB for the public catalog.
export const GET = async ({ locals }) => {
	const u = locals.user!;
	const [courses, s, { plan }] = await Promise.all([
		openCourses(u.id),
		stats(u.id),
		planFor(u.id),
		// The palette loads this once per page load, the first time it opens.
		track('search_open', u.id)
	]);
	const narrow = narrowFor(u);
	const hits: Hit[] = courses.flatMap((c) => {
		const look = { icon: c.icon, color: c.color, locked: lockedCourse(plan, c, narrow) };
		return [
			{
				kind: 'course' as const,
				id: c.id,
				title: c.title,
				meta: c.summary,
				text: norm([c.summary, c.track ?? '', ...c.modules.map((m) => m.title)].join(' ')),
				href: `/app/courses/${c.id}`,
				minutes: c.minutes,
				done:
					c.exercises.length > 0 &&
					c.exercises.every((e) => s.progress.get(e.id)?.completedAt),
				...look
			},
			...c.modules.flatMap((m) =>
				m.exercises.map((e) => {
					const locked = !opens(plan, c, e.id, narrow);
					return {
						kind: 'exercise' as const,
						id: e.id,
						title: e.title,
						meta: `${c.title} · ${m.title}`,
						text: norm([m.title, ...e.objectives, ...e.concepts].join(' ')),
						// A locked exercise opens its course page, which offers the upgrade.
						href: locked ? `/app/courses/${c.id}` : `/app/learn/${e.id}`,
						minutes: e.minutes,
						done: Boolean(s.progress.get(e.id)?.completedAt),
						...look,
						locked
					};
				})
			)
		];
	});
	return json(hits, { headers: { 'cache-control': 'private, no-store' } });
};
