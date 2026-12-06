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
