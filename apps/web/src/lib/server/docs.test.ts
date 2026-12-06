import { expect, test } from 'vitest';
import { help } from './docs.ts';
import { hourPack, plans } from '#lib/plans.ts';

// Free can buy one hour pack a month (#380). The help page said both, a paragraph apart.
test('the lab hours help lets the plans that can buy hour packs buy them', () => {
	const page = help.find((d) => d.slug === 'lab-hours')!.html;
	for (const id of hourPack.plans)
		expect(page).not.toMatch(
			new RegExp(`${plans[id as keyof typeof plans].name}[^.]*cannot buy`)
		);
});
