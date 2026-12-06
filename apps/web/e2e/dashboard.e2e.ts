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
