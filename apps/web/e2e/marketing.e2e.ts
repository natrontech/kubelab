import { expect, test } from '@playwright/test';
import { open } from './helpers.ts';

const phone = { viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true };

test.describe('the mobile menu before the page script runs', () => {
	test.use({ ...phone, javaScriptEnabled: false });

	test('opens with a tap', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('button', { name: 'Menu' }).tap();
		await expect(
			page.getByRole('navigation', { name: 'Mobile' }).getByRole('link', { name: 'Pricing' })
		).toBeVisible();
	});
});

test.describe('the mobile menu', () => {
	test.use(phone);

	test('closes on Escape and after a link', async ({ page }) => {
		await open(page, '/');
		const menu = page.getByRole('navigation', { name: 'Mobile' });
		const toggle = page.getByRole('button', { name: 'Menu' });
		await toggle.tap();
		await expect(menu).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await toggle.tap();
		await menu.getByRole('link', { name: 'Pricing' }).tap();
		await page.waitForURL('**/pricing');
		await expect(menu).toBeHidden();
	});
});

test.describe('public pages on a phone', () => {
	test.use(phone);

	// Sections crop on purpose, so a page can cut text without any horizontal scroll.
	test('no text runs past the right edge', async ({ page }) => {
		for (const path of ['/', '/courses', '/pricing', '/workshops', '/cka', '/ckad', '/de']) {
			expect((await page.goto(path))?.status(), path).toBe(200);
			await page.waitForLoadState('networkidle');
			const cut = await page.evaluate(() =>
				[...document.querySelectorAll('main :is(h1, h2, h3, p, li, a, button)')]
					// Decoration and the marquee run past the edge by design.
					.filter((e) => !e.closest('[aria-hidden="true"], [inert], .marquee'))
					.filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
					.map((e) => `${e.tagName} ${e.textContent!.trim().slice(0, 40)}`)
			);
			expect(cut, path).toEqual([]);
		}
	});
});

test('the exercise marquee shows a focused link and resets when focus leaves', async ({ page }) => {
	await open(page, '/');
	// The far end of a row, thousands of pixels out. The inert loop copy is not a link here.
	const link = page.locator('.marquee ul:not([inert]) a').last();
	await link.focus();
	await expect(link).toBeInViewport();
	await page.getByRole('link', { name: 'See all exercises' }).focus();
	expect(await link.evaluate((a) => a.closest('.overflow-hidden')!.scrollLeft)).toBe(0);
});

test('the audience tabs move with the arrow keys', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('tab', { name: 'Learners' }).focus();
	await page.keyboard.press('ArrowLeft');
	const trainers = page.getByRole('tab', { name: 'Trainers' });
	await expect(trainers).toBeFocused();
	await expect(trainers).toHaveAttribute('aria-selected', 'true');
});
