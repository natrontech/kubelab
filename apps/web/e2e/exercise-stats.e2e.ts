import { expect, test } from '@playwright/test';
import { login } from './helpers.ts';

// A solved exercise shows the learner's own run. The lab is faked: the stats come from the
// page load, not the lab (seed.ts gives the learner check runs and start times).
test('a solved exercise shows how the learner solved it', async ({ page }) => {
	await page.route('**/api/env', (r) =>
		r.fulfill({
			json: {
				env: null,
				lastError: null,
				terminal: null,
				plan: {
					id: 'pro',
					name: 'Pro',
					minutesTotal: 6000,
					minutesUsed: 0,
					sizes: ['small']
				}
			}
		})
	);
	await login(page, 'learner@example.test', '/app/learn/kubernetes-basics/first-steps/run-pod');
	await expect(page.getByText(/^Your run: Solved in \d+ min · \d checks?/)).toBeVisible();
});
