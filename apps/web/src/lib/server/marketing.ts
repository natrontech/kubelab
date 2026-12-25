// Facts and prices for public pages. Prices come from the PRICING env var
// (kept out of the repo until launch); without it the pages show no numbers.
import { FREE_NARROW_FROM, PRICING } from '$app/env/private';
import { catalog } from '#lib/server/catalog.ts';
import { narrowed, plans } from '#lib/plans.ts';

export function facts() {
	const courses = catalog();
	return {
		courses: courses.map((c) => ({
			id: c.id,
			title: c.title,
			summary: c.summary,
			level: c.level,
			track: c.track ?? null,
			icon: c.icon,
			color: c.color,
			exercises: c.exercises.length,
			minutes: c.minutes
		})),
		exercises: courses.reduce((n, c) => n + c.exercises.length, 0),
		freeHours: plans.free.hours
	};
}

export const pricing = () => PRICING;

/**
 * Whether this account, or a visitor without one, gets the narrowed Free: the switch is a
 * Week Pass price in PRICING and FREE_NARROW_FROM. opens() in plans.ts takes the answer.
 */
export const narrowFor = (user?: { createdAt: Date | string } | null) =>
	narrowed(Boolean(PRICING.week?.once), FREE_NARROW_FROM, user?.createdAt);
