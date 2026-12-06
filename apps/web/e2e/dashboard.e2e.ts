import { expect, test } from '@playwright/test';
import { login } from './helpers.ts';

test('the continue card shows how far its course is', async ({ page }) => {
	await login(page, 'learner@example.test');
	const bar = page.getByRole('progressbar', { name: /^Kubernetes basics progress$/ });
	await expect(bar).toBeVisible();
	const [done, total] = [
		Number(await bar.getAttribute('aria-valuenow')),
		Number(await bar.getAttribute('aria-valuemax'))
	];
	expect(total).toBeGreaterThan(done);
	// The same count as the course card below it.
	await expect(page.getByText(`${done}/${total} solved`)).toHaveCount(2);
});

test('the course page continues where the dashboard does', async ({ page }) => {
	await login(page, 'learner@example.test');
	// The learner left an exercise open further down the course than the first unsolved one.
	const card = page.locator('a[href^="/app/learn/"]').first();
	const href = await card.getAttribute('href');
	const title = await card.getByRole('heading').textContent();
	await page.goto('/app/courses/kubernetes-basics');
	await expect(page.getByRole('link', { name: 'Continue', exact: true })).toHaveAttribute(
		'href',
		href!
	);
	await expect(page.getByText(`Up next: ${title}`)).toBeVisible();
});
