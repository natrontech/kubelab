import { expect, test } from '@playwright/test';
import { plans } from '../src/lib/plans.ts';

test('robots.txt points at the sitemap, which lists the courses', async ({ request, baseURL }) => {
	const robots = await request.get('/robots.txt');
	expect(robots.ok()).toBe(true);
	expect(await robots.text()).toContain(`Sitemap: ${baseURL}/sitemap.xml`);

	const r = await request.get('/sitemap.xml');
	expect(r.ok()).toBe(true);
	expect(r.headers()['content-type']).toContain('xml');
	const xml = await r.text();
	expect(xml).toContain(`<loc>${baseURL}/courses/kubernetes-basics</loc>`);
	expect(xml).toContain(`<loc>${baseURL}/help</loc>`);
	expect(xml).toContain(`<loc>${baseURL}/changelog</loc>`);
	expect(xml).not.toContain('/c/');
});

test('a course page has a canonical link and social preview tags', async ({ page, baseURL }) => {
	await page.goto('/courses/kubernetes-basics');
	const url = `${baseURL}/courses/kubernetes-basics`;
	await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
	await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
		'content',
		'Kubernetes basics · KubeLab'
	);
	await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', url);
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
		'content',
		`${baseURL}/og.png`
	);
	await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
		'content',
		'summary_large_image'
	);
	expect((await page.request.get('/og.png')).headers()['content-type']).toBe('image/png');
});

test('help pages render with plan numbers filled in', async ({ page }) => {
	await page.goto('/help');
	await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible();
	const links = page.locator('main a[href^="/help/"]');
	expect(await links.count()).toBeGreaterThanOrEqual(6);

	await links.filter({ hasText: 'Lab hours and plans' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Lab hours and plans' })
	).toBeVisible();
	await expect(page.locator('article')).toContainText(
		`${plans.free.hoursPerMonth} lab hours a month`
	);
	await expect(page.locator('article')).not.toContainText('{{');
});

test('changelog renders CHANGELOG.md', async ({ page }) => {
	await page.goto('/changelog');
	await expect(page.getByRole('heading', { level: 1, name: 'Changelog' })).toBeVisible();
	await expect(page.getByRole('heading', { level: 2, name: 'Unreleased' })).toBeVisible();
});
