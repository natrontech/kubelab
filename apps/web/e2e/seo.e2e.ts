import { expect, test, type Page } from '@playwright/test';
import { loadContent, renderExercise } from '../src/lib/server/content.ts';
import { plans } from '../src/lib/plans.ts';
import { open, skipIfNarrow } from './helpers.ts';

/** Every JSON-LD node on the page, flattened out of its @graph. */
async function ld(page: Page) {
	const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
	return blocks.flatMap((b) => JSON.parse(b)['@graph'] as Record<string, unknown>[]);
}

test('security.txt sends reports to the private advisories and has not expired', async ({
	request,
	baseURL
}) => {
	const r = await request.get('/.well-known/security.txt');
	expect(r.ok()).toBe(true);
	expect(r.headers()['content-type']).toContain('text/plain');
	const txt = await r.text();
	expect(txt).toContain('Contact: https://github.com/natrontech/kubelab/security/advisories/new');
	expect(txt).toContain(`Canonical: ${baseURL}/.well-known/security.txt`);
	// RFC 9116: Expires is required and should be less than a year ahead.
	const expires = Date.parse(txt.match(/^Expires: (.+)$/m)![1]);
	expect(expires).toBeGreaterThan(Date.now() + 30 * 864e5);
	expect(expires).toBeLessThan(Date.now() + 365 * 864e5);
});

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
	// open waits out the reload a cold dev server sends once it has bundled its dependencies.
	await open(page, '/');
	const home = await ld(page);
	expect(home.map((n) => n['@type'])).toEqual(['Organization', 'WebSite', 'FAQPage']);
	expect((home[2].mainEntity as unknown[]).length).toBeGreaterThan(3);

	await page.goto('/courses/kubernetes-basics');
	const [course, crumbs] = await ld(page);
	expect(course).toMatchObject({ '@type': 'Course', name: 'Kubernetes basics' });
	expect(course.hasCourseInstance).toEqual([expect.objectContaining({ courseMode: 'Online' })]);
	expect(crumbs['@type']).toBe('BreadcrumbList');

	await page.getByRole('link', { name: /Run a Pod with kubectl run/ }).click();
	await expect(page).toHaveURL(/\/courses\/kubernetes-basics\/first-steps\/run-pod$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Run a Pod with kubectl run');
	expect((await ld(page)).map((n) => n['@type'])).toEqual(['LearningResource', 'BreadcrumbList']);
	await expect(
		page.getByRole('complementary').getByRole('link', { name: 'Start free' })
	).toHaveAttribute(
		'href',
		'/signup?next=%2Fapp%2Flearn%2Fkubernetes-basics%2Ffirst-steps%2Frun-pod'
	);
});

test('a paid course leads a new account to its free first exercise, from every page', async ({
	page
}) => {
	skipIfNarrow();
	// The Free plan opens the first exercise of a paid course and locks the rest (plans.ts opens()).
	const [first, second] = loadContent('../../content').find(
		(c) => c.id === 'kubernetes-advanced'
	)!.exercises;
	const next = `/signup?next=${encodeURIComponent(`/app/learn/${first.id}`)}`;
	const card = page.getByRole('complementary');

	await open(page, '/courses/kubernetes-advanced');
	await expect(card.getByRole('link', { name: 'Start free' })).toHaveAttribute('href', next);

	await open(page, `/courses/${first.id}`);
	await expect(card.getByRole('link', { name: 'Start free' })).toHaveAttribute('href', next);
	await expect(card.getByText('Free to try.')).toBeVisible();

	// A locked exercise says what is free, and its button goes there.
	await open(page, `/courses/${second.id}`);
	await expect(card.getByRole('link', { name: 'Try the first exercise free' })).toHaveAttribute(
		'href',
		next
	);
	await expect(card.getByText('The first exercise of the course is free to try.')).toBeVisible();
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
	await expect(page.locator('article')).toContainText(`${plans.free.hours} lab hours to try`);
	await expect(page.locator('article')).not.toContainText('{{');
});

test('changelog renders CHANGELOG.md', async ({ page }) => {
	await page.goto('/changelog');
	await expect(page.getByRole('heading', { level: 1, name: 'Changelog' })).toBeVisible();
	// The newest section: a release, or what is not released yet.
	await expect(
		page.getByRole('heading', { level: 2, name: /^(Unreleased|\d+\.\d+\.\d+)/ }).first()
	).toBeVisible();
});

test('icons are files, sign-in steps and join links stay out of search', async ({
	page,
	request
}) => {
	// Search engines fetch the icon by URL; a data: URI shows their generic globe.
	for (const f of ['/favicon.svg', '/favicon.ico', '/apple-touch-icon.png'])
		expect((await request.get(f)).status(), f).toBe(200);
	await page.goto('/');
	await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg');

	for (const p of ['/signup?next=%2Fapp', '/de/login', '/check-email'])
		expect((await request.get(p)).headers()['x-robots-tag'], p).toBe('noindex');
	await page.goto('/join/NOSUCHCODE');
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('a join link previews in chat with the workshop name, still out of search', async ({
	page,
	baseURL
}) => {
	// Trainers paste the join link into Slack or Teams: the preview names the workshop.
	await page.goto('/join/DEMO-2026');
	const title = await page.title();
	expect(title).not.toBe('Join a workshop · KubeLab');
	await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', title);
	await expect(page.locator('meta[property="og:description"]')).toHaveAttribute('content', /\S/);
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
		'content',
		`${baseURL}/og.png`
	);
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
});

test('German pages describe their preview in German', async ({ page }) => {
	await page.goto('/de');
	await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'de_CH');
	await expect(page.locator('meta[property="og:locale:alternate"]')).toHaveAttribute(
		'content',
		'en_US'
	);
	await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
		'content',
		'KubeLab: einen Cluster kaputt machen und reparieren.'
	);
	await page.goto('/de/workshops');
	const [service] = await ld(page);
	expect(service).toMatchObject({
		name: 'KubeLab-Workshops',
		serviceType: 'Kubernetes-Schulung'
	});
	// The preview card's text is German too.
	const image = page.locator('meta[property="og:image"]');
	await expect(image).toHaveAttribute('content', /\/og\/de-workshops\.png$/);
	await page.goto('/de/pricing');
	await expect(image).toHaveAttribute('content', /\/og\/de-pricing\.png$/);
	await page.goto('/de');
	await expect(image).toHaveAttribute('content', /\/og\/de\.png$/);
	expect((await page.request.get('/og/de.png')).ok()).toBe(true);

	// Plans renew: each subscription price says its period. Offers need PRICING (ops repo).
	await page.goto('/pricing');
	const product = (await ld(page)).find((n) => n['@type'] === 'Product');
	test.skip(!product, 'no PRICING in this environment');
	const offers = product!.offers as { name: string; priceSpecification?: object }[];
	expect(offers.find((o) => o.name.endsWith('monthly'))?.priceSpecification).toMatchObject({
		billingDuration: 'P1M'
	});
	expect(offers.find((o) => o.name.endsWith('yearly'))?.priceSpecification).toMatchObject({
		billingDuration: 'P1Y'
	});
});

test('a German course page describes the course in German, within 160 characters', async ({
	request
}) => {
	const description = async (path: string) =>
		(await (await request.get(path)).text()).match(
			/<meta name="description" content="([^"]*)"/
		)![1];
	const en = await description('/courses/linux-basics');
	const de = await description('/de/courses/linux-basics');
	expect(de).toMatch(/^\d+ Übungen mit automatischen Checks\. /);
	expect(de).not.toBe(en);
	expect(de.length).toBeLessThanOrEqual(160);
});

// Search results cut titles past about 60 characters and descriptions past about 160. Two pages
// with one title compete for the same search, so every title is unique (German course pages had
// the English one).
test('every page in the sitemap has its own title and a description that fit a search result', async ({
	request
}) => {
	const text = (s = '') =>
		s.replace(
			/&(amp|quot|#39|lt|gt);/g,
			(_, e) => ({ amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' })[e as 'amp']
		);
	const xml = await (await request.get('/sitemap.xml')).text();
	const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
	expect(paths.length).toBeGreaterThan(100);
	const long: string[] = [];
	const seen = new Map<string, string>();
	for (const p of paths) {
		const html = await (await request.get(p)).text();
		const title = text(html.match(/<title>([^<]*)<\/title>/)?.[1]);
		const description = text(html.match(/<meta name="description" content="([^"]*)"/)?.[1]);
		if (!title || title.length > 60 || !description || description.length > 160)
			long.push(`${p}: title ${title.length}, description ${description.length}`);
		if (seen.has(title)) long.push(`${p}: same title as ${seen.get(title)}`);
		seen.set(title, p);
	}
	expect(long).toEqual([]);
});
