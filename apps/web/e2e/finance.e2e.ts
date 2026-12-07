import { expect, test } from '@playwright/test';
import { axe, login } from './helpers.ts';

// scripts/seed.ts: learner has Pro, exam has an Exam Pass.
const ADMIN = 'admin@example.test';

test('an admin reads customers and money on the finance page', async ({ page }) => {
	await login(page, ADMIN, '/admin/finance');
	await expect(page.getByRole('heading', { name: 'Finance', level: 1 })).toBeVisible();

	await test.step('customers come from our records', async () => {
		const pro = page.getByText('Pro subscribers').locator('..');
		await expect(pro.locator('dd').first()).not.toHaveText('0');
		await expect(page.getByRole('region', { name: 'Customers table' })).toBeVisible();
	});

	await test.step('money comes from Stripe, or says it is missing', async () => {
		// CI runs without Stripe; make e2e has stripe-mock.
		if (process.env.STRIPE_SECRET_KEY)
			await expect(page.getByText(/^Stripe read /)).toBeVisible();
		else await expect(page.getByText('Money is missing: Stripe did not answer')).toBeVisible();
	});

	await test.step('the page fits a phone', async () => {
		const vp = page.viewportSize()!;
		await page.setViewportSize({ width: 390, height: 800 });
		await expect
			.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
			.toBe(390);
		await page.setViewportSize(vp);
	});

	await axe(page, '/admin/finance');
});
