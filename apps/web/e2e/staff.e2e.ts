import { expect, test } from '@playwright/test';
import { login, open } from './helpers.ts';

// scripts/seed.ts: the admin has no purchase of their own.
const ADMIN = 'admin@example.test';

test('an admin has Pro without paying, and nothing to buy or cancel for it', async ({ page }) => {
	await login(page, ADMIN, '/app/settings/billing');
	await expect(page.getByRole('heading', { name: 'Pro plan (staff)' })).toBeVisible();
	await expect(page.getByText('Included with your staff account. Nothing to pay.')).toBeVisible();
	await expect(page.getByText(/ of \d+ h used/)).toBeVisible();
	await expect(page.getByRole('link', { name: 'Cancel contracts here' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Manage billing' })).toHaveCount(0);

	for (const plan of ['pro', 'pass']) {
		const r = await page.request.post('/api/billing/checkout', {
			headers: { origin: new URL(page.url()).origin },
			data: { plan }
		});
		expect(r.status()).toBe(409);
		expect((await r.json()).message).toMatch(/^Your staff account already includes everything/);
	}

	// Practice exams come with Pro.
	await open(page, '/app/exams');
	await expect(page.getByText('Practice exams come with Pro and Exam Pass.')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'See plans' })).toHaveCount(0);
});
