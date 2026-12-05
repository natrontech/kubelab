import { expect, test } from '@playwright/test';

test('German pages live under /de, English stays at /', async ({ page }) => {
	await page.goto('/de/courses');
	await expect(page.getByRole('heading', { level: 1, name: 'Kurse' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(page.getByRole('banner').getByRole('link', { name: 'Kurse' })).toHaveAttribute(
		'href',
		'/de/courses'
	);
	// Pricing has no German page yet: the link stays English.
	await expect(page.getByRole('banner').getByRole('link', { name: 'Preise' })).toHaveAttribute(
		'href',
		'/pricing'
	);

	// The language switch opens the same page in English, text and lang attribute included.
	await page.getByRole('banner').getByRole('link', { name: 'English' }).click();
	await expect(page).toHaveURL(/\/courses$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Courses' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'en');
	await page.getByRole('banner').getByRole('link', { name: 'Deutsch' }).click();
	await expect(page).toHaveURL(/\/de\/courses$/);
});

test('the German home page links its English twin for search engines', async ({ page }) => {
	await page.goto('/de');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		/Ein Cluster\s*nur für\s*dich\./
	);
	await expect(page.getByRole('link', { name: 'Kostenlos starten' }).first()).toBeVisible();
	const alt = (l: string) => page.locator(`link[rel="alternate"][hreflang="${l}"]`);
	await expect(alt('en')).toHaveAttribute('href', /\/$/);
	await expect(alt('de')).toHaveAttribute('href', /\/de$/);
	await expect(alt('x-default')).toHaveAttribute('href', /\/$/);
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/de$/);

	// An English-only page offers no switch and no alternates.
	await page.goto('/pricing');
	await expect(page.getByRole('link', { name: 'Deutsch' })).toHaveCount(0);
	await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
});

test('the sitemap lists both languages with alternates', async ({ request }) => {
	const xml = await (await request.get('/sitemap.xml')).text();
	expect(xml).toMatch(/<loc>[^<]+\/de<\/loc><xhtml:link rel="alternate" hreflang="en"/);
	expect(xml).toMatch(/<loc>[^<]+\/de\/courses<\/loc>/);
	expect(xml).not.toContain('/de/pricing');
});

test('/de reaches no page without a German version', async ({ request }) => {
	for (const path of [
		'/de/pricing',
		'/de/admin',
		'/de/app',
		'/de/api/feedback',
		'/de/legal/privacy'
	])
		expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
	const post = await request.post('/de/api/feedback', { data: 'x', maxRedirects: 0 });
	expect(post.status()).toBe(404);
});
