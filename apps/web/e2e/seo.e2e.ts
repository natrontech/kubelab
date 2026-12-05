import { expect, test, type Page } from '@playwright/test';
import { loadContent, renderExercise } from '../src/lib/server/content.ts';
import { plans } from '../src/lib/plans.ts';

/** Every JSON-LD node on the page, flattened out of its @graph. */
async function ld(page: Page) {
	const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
	return blocks.flatMap((b) => JSON.parse(b)['@graph'] as Record<string, unknown>[]);
}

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
	expect(xml).toContain(`<loc>${baseURL}/courses/kubernetes-basics/first-steps/run-pod</loc>`);
	expect(xml).not.toContain('/c/');
	expect(await robots.text()).toContain('Disallow: /app/');
});

test('public pages carry structured data', async ({ page }) => {
	await page.goto('/');
	const home = await ld(page);
	expect(home.map((n) => n['@type'])).toEqual(['Organization', 'WebSite', 'FAQPage']);
	expect((home[2].mainEntity as unknown[]).length).toBeGreaterThan(3);

	await page.goto('/courses/kubernetes-basics');
	const [course, crumbs] = await ld(page);
	expect(course).toMatchObject({ '@type': 'Course', name: 'Kubernetes basics' });
	expect(course.hasCourseInstance).toEqual([expect.objectContaining({ courseMode: 'Online' })]);
	expect(crumbs['@type']).toBe('BreadcrumbList');

	await page.getByRole('link', { name: /Run a pod with kubectl run/ }).click();
	await expect(page).toHaveURL(/\/courses\/kubernetes-basics\/first-steps\/run-pod$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Run a pod with kubectl run');
	expect((await ld(page)).map((n) => n['@type'])).toEqual(['LearningResource', 'BreadcrumbList']);
	await expect(
		page.getByRole('complementary').getByRole('link', { name: 'Start free' })
	).toHaveAttribute(
		'href',
		'/signup?next=%2Fapp%2Flearn%2Fkubernetes-basics%2Ffirst-steps%2Frun-pod'
	);
});

test('exercise pages never show checks, hints or solutions', async ({ request }) => {
	const decode = (s: string) =>
		s
			.replace(/<[^>]+>/g, ' ')
			.replace(/&lt;/g, '<')
			.replace(/&gt;/g, '>')
			.replace(/&quot;/g, '"')
			.replace(/&#39;/g, "'")
			.replace(/&amp;/g, '&');
	// Lines long enough that the task text would not say them by chance.
	const lines = (s: string) =>
		s
			.split('\n')
			.map((l) => l.replace(/[`*]/g, '').trim())
			.filter((l) => l.length > 24 && !l.startsWith('```'));
	const courses = loadContent('../../content');
	const exercises = courses.flatMap((c) => c.exercises);
	expect(exercises.length).toBeGreaterThan(50);
	let checked = 0;
	for (const e of exercises) {
		const r = await request.get(`/courses/${e.id}`);
		expect(r.status(), e.id).toBe(200);
		// The whole HTML, hydration data included.
		const html = decode(await r.text());
		const x = renderExercise(e, 'public');
		// A line the task text states itself (a curl to try, say) is no secret.
		const task = x.readme.replace(/[`*]/g, '');
		const secret = [
			...x.checks.map((c) => c.title),
			...x.hints.flatMap(lines),
			...lines(x.solutionScript)
		].filter((s) => !task.includes(s));
		for (const s of secret) expect(html, `${e.id} shows: ${s}`).not.toContain(s);
		checked += secret.length;
	}
	// Not vacuous: most exercises have several check titles and hint lines.
	expect(checked).toBeGreaterThan(exercises.length * 3);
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
		`${baseURL}/og/course-kubernetes-basics.png`
	);
	await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
		'content',
		'summary_large_image'
	);
	for (const img of ['/og.png', '/og/course-kubernetes-basics.png'])
		expect((await page.request.get(img)).headers()['content-type']).toBe('image/png');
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
