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

test('the exercise marquee shows a focused link and resets when focus leaves', async ({ page }) => {
	await open(page, '/');
	// The far end of a row, thousands of pixels out. The inert loop copy is not a link here.
	const link = page.locator('.marquee ul:not([inert]) a').last();
	await link.focus();
	await expect(link).toBeInViewport();
	await page.getByRole('link', { name: 'See all exercises' }).focus();
	expect(await link.evaluate((a) => a.closest('.overflow-hidden')!.scrollLeft)).toBe(0);
});
