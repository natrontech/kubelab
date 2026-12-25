// Facts and prices for public pages. Prices come from the PRICING env var
// (kept out of the repo until launch); without it the pages show no numbers.
import { FREE_NARROW_FROM, PRICING } from '$app/env/private';
import { catalog } from '#lib/server/catalog.ts';
import { narrowed, plans } from '#lib/plans.ts';
import { money } from '#lib/money.ts';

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

/** The Week Pass is for sale once it has a price: until then no page offers it and checkout refuses it. */
export const weekForSale = () => Boolean(pricing().week?.once);

/**
 * The prices a wall shows. The Week Pass only on Free, while it is for sale and the account
 * may buy one (`refunded`: an earlier one ended by a refund). Pro is the monthly price. A
 * missing price is null, and the wall shows no button for it.
 */
export function offers(plan: string, refunded = false) {
	const p = pricing();
	return {
		week:
			plan === 'free' && !refunded && p.week?.once
				? money(p.week.once, p.week.currency)
				: null,
		pro: p.pro?.monthly ? money(p.pro.monthly, p.pro.currency) : null,
		pass: p.pass?.once ? money(p.pass.once, p.pass.currency) : null
	};
}
export type Offers = ReturnType<typeof offers>;

/**
 * Whether this account, or a visitor without one, gets the narrowed Free: the switch is a
 * Week Pass price in PRICING and FREE_NARROW_FROM. opens() in plans.ts takes the answer.
 */
export const narrowFor = (user?: { createdAt: Date | string } | null) =>
	narrowed(weekForSale(), FREE_NARROW_FROM, user?.createdAt);
