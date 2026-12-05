import { expect, test } from '@playwright/test';

test('German pages live under /de, English stays at /', async ({ page }) => {
	await page.goto('/de/courses');
	await expect(page.getByRole('heading', { level: 1, name: 'Kurse' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');

	await page.goto('/courses');
	await expect(page.getByRole('heading', { level: 1, name: 'Courses' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('/de reaches no page without a German version', async ({ request }) => {
	for (const path of ['/de', '/de/admin', '/de/app', '/de/api/feedback', '/de/legal/privacy'])
		expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
	const post = await request.post('/de/api/feedback', { data: 'x', maxRedirects: 0 });
	expect(post.status()).toBe(404);
});
