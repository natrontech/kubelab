import { expect, test } from '@playwright/test';
import { login, open } from './helpers.ts';

test('inline values and code blocks in the task copy on click', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await login(page, 'learner@example.test');
	await open(page, '/app/learn/kubernetes-basics/first-steps/run-pod');
	const value = page.locator('article button.copy-code').first();
	const text = (await value.textContent())!.trim();
	// The icon at the end of each value says it copies, also without hover.
	expect(
		await value.locator('code').evaluate((c) => getComputedStyle(c, '::after').maskImage)
	).toContain('svg');
	// Docs links leave the lab open.
	const docs = page.locator('article a[href^="https://kubernetes.io"]').first();
	await expect(docs).toHaveAttribute('target', '_blank');
	await expect(docs).toContainText('(opens in a new tab)');
	await value.focus();
	await page.keyboard.press('Enter');
	await expect(value).toHaveAttribute('data-copied', '');
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
	const block = page.locator('article pre button.copy-block').first();
	if (await block.count()) {
		await block.click();
		await expect(block).toHaveText('Copied');
	}
});

test('the account menu shows Team only to team admins', async ({ page }) => {
	await login(page, 'learner@example.test');
	await page.locator('[aria-controls="account-menu"]').click();
	await expect(page.locator('#account-menu')).toContainText('Settings and billing');
	await expect(page.locator('#account-menu').getByRole('link', { name: 'Team' })).toHaveCount(0);
});
