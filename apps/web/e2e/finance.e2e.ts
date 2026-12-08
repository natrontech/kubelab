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
		// A fresh database has no lab or payment yet: then the empty state shows instead.
		await expect(
			page
				.getByRole('region', { name: 'Customers table' })
				.or(page.getByText('No customers or labs in the last 12 months.'))
		).toBeVisible();
	});

	await test.step('money comes from Stripe, or says it is missing', async () => {
		// CI runs without Stripe; make e2e has stripe-mock.
		if (process.env.STRIPE_SECRET_KEY)
			await expect(page.getByText(/^Stripe read /)).toBeVisible();
		else await expect(page.getByText('Money is missing: Stripe did not answer')).toBeVisible();
	});

	await test.step('costs say what is not connected instead of guessing', async () => {
		const costs = page.getByRole('region', { name: 'Costs and margin per month' });
		await expect(costs.getByText("left out, Hetzner's API has no prices")).toBeVisible();
		// make e2e and CI have no Hetzner token: one callout says so, the costs table shows
		// lab hours only.
		await expect(
			page.getByRole('status').filter({ hasText: 'Costs and margin need Hetzner' })
		).toContainText('Set HCLOUD_READ_TOKEN to a read-only API token');
		await expect(costs.getByRole('columnheader', { name: 'Profit' })).toBeHidden();
		await expect(costs.getByText('not connected', { exact: true })).toHaveCount(0);
		await expect(page.getByRole('heading', { name: 'Per plan, last 30 days' })).toBeVisible();
	});

	await test.step('the admin nav leads here', async () => {
		const link = page
			.getByRole('navigation', { name: 'Admin' })
			.getByRole('link', { name: 'Finance' });
		await expect(link).toHaveAttribute('aria-current', 'page');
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
