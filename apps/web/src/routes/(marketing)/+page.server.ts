import { catalog } from '#lib/server/catalog.ts';
import { facts, narrowFor, pricing } from '#lib/server/marketing.ts';

// Every public exercise for the marquee, the courses taking turns, so neighbours differ.
function all() {
	const lists = catalog().map((c) =>
		c.exercises.map((e) => ({ id: e.id, title: e.title, color: c.color }))
	);
	const most = Math.max(0, ...lists.map((l) => l.length));
	return Array.from({ length: most }, (_, i) => lists.flatMap((l) => l[i] ?? [])).flat();
}

export const load = ({ locals }) => ({
	facts: facts(),
	pricing: pricing(),
	narrow: narrowFor(locals.user),
	all: all()
});
