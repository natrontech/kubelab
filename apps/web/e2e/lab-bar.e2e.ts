import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers.ts';

// The lab view's top bar. The lab is faked like in editor.e2e.ts: CI has no lab plane.
const EX = '/app/learn/kubernetes-basics/first-steps/run-pod';

async function fakeLab(page: Page) {
	await page.route('**/api/env', (r) => {
		const now = new Date().toISOString();
		return r.fulfill({
			json: {
				env: {
					id: 'e2e-env',
					state: 'ready',
					size: 'small',
					expiresAt: new Date(Date.now() + 3600_000).toISOString(),
					requestedAt: now,
					readyAt: now,
					idleMinutes: 0,
					queue: 0
				},
				lastError: null,
				terminal: { url: 'ws://localhost/e2e-term', token: 't' },
				plan: {
					id: 'pro',
					name: 'Pro',
					minutesTotal: 6000,
					minutesUsed: 0,
					sizes: ['small']
				}
			}
		});
	});
	await page.route('**/api/exercise/**', (r) => r.fulfill({ json: {} }));
	await page.routeWebSocket(/e2e-term/, (ws) => ws.send('kubelab:~# '));
}

test('the breadcrumb opens the whole course and jumps to another module', async ({ page }) => {
	await fakeLab(page);
	await login(page, 'learner@example.test', EX);
	await page.getByRole('button', { name: /course outline/ }).click();
	const outline = page.getByRole('dialog', { name: 'Kubernetes basics' });
	// Every module, not only the current one.
	await expect(outline.getByRole('heading', { name: /First steps/ })).toBeVisible();
	await expect(outline.getByRole('heading', { level: 3 })).not.toHaveCount(1);
	const current = outline.locator('[aria-current="page"]');
	await expect(current).toHaveAttribute('href', EX);
	await expect(current).toBeFocused();
	const other = outline
		.getByRole('region', { name: /Deploy and scale/ })
		.getByRole('link')
		.first();
	const href = await other.getAttribute('href');
	await other.click();
	await expect(page).toHaveURL(href!);
});

test('the session control shows session time and lab hours, and stops the lab', async ({
	page
}) => {
	await fakeLab(page);
	let stopped = false;
	await page.route('**/api/env', (r) => {
		if (r.request().method() === 'DELETE') stopped = true;
		return r.fallback();
	});
	await login(page, 'learner@example.test', EX);
	const control = page.getByRole('button', { name: /^Lab: Running/ });
	await expect(control).toContainText(/\d+ min left/);
	await control.click();
	const panel = page.getByRole('dialog', { name: 'Lab running' });
	await expect(panel.getByText('This session')).toBeVisible();
	await expect(panel.getByText('Lab hours this month')).toBeVisible();
	await expect(panel.getByText('100 h 0 min left')).toBeVisible();
	await expect(panel.getByText(/count only while a lab runs/)).toBeVisible();
	await panel.getByRole('button', { name: 'Stop and save' }).click();
	await expect(panel).toBeHidden();
	await expect.poll(() => stopped).toBe(true);
});

test('the Concepts link opens the cards in a new tab, which leads back to the exercise', async ({
	page
}) => {
	await fakeLab(page);
	await login(page, 'learner@example.test', EX);
	const popup = page.waitForEvent('popup');
	await page.getByRole('link', { name: /^Concepts/ }).click();
	const cards = await popup;
	await expect(cards).toHaveURL(/\/app\/concepts\/kubernetes-basics\/first-steps\?/);
	await expect(cards.getByText(/^Concept 1 of \d/)).toBeVisible();
	const back = cards.getByRole('banner').getByRole('link', { name: 'Back to the exercise' });
	await expect(back).toHaveAttribute('href', EX);
	await cards.waitForLoadState('networkidle');
	const closed = cards.waitForEvent('close');
	// The click closes the tab, and Playwright may report that as a failed click. The close proves it.
	await back.click().catch(() => {});
	await closed;
	await expect(page).toHaveURL(EX);
});
