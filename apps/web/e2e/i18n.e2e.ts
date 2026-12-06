import { expect, test } from '@playwright/test';

test('German pages live under /de, English stays at /', async ({ page }) => {
	await page.goto('/de/courses');
	await expect(page.getByRole('heading', { level: 1, name: 'Kurse' })).toBeVisible();
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(page.getByRole('banner').getByRole('link', { name: 'Kurse' })).toHaveAttribute(
		'href',
		'/de/courses'
	);
	await expect(page.getByRole('banner').getByRole('link', { name: 'Preise' })).toHaveAttribute(
		'href',
		'/de/pricing'
	);
	// Help has no German page: the link stays English.
	await expect(
		page.getByRole('contentinfo').getByRole('link', { name: 'Hilfe' })
	).toHaveAttribute('href', '/help');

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
	await page.goto('/help');
	await expect(page.getByRole('link', { name: 'Deutsch' })).toHaveCount(0);
	await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(0);
});

test('the sitemap lists both languages with alternates', async ({ request }) => {
	const xml = await (await request.get('/sitemap.xml')).text();
	expect(xml).toMatch(/<loc>[^<]+\/de<\/loc><xhtml:link rel="alternate" hreflang="en"/);
	expect(xml).toMatch(/<loc>[^<]+\/de\/courses<\/loc>/);
	expect(xml).toMatch(/<loc>[^<]+\/de\/pricing<\/loc>/);
	expect(xml).toMatch(/<loc>[^<]+\/de\/courses\/linux-basics<\/loc>/);
	expect(xml).not.toContain('/de/help');
	expect(xml).not.toMatch(/\/de\/courses\/[^/<]+\/[^<]+<\/loc>/);
});

test('German pages link German pages and explain a 404 in German', async ({ page }) => {
	await page.goto('/de');
	const card = page.locator('a[href^="/de/courses/"]').first();
	await expect(card).toBeVisible();
	await expect(page.locator('main a[href^="/courses/"]')).toHaveCount(0);
	await page.goto('/de/courses/nope');
	await expect(
		page.getByText('Prüf die Adresse oder fang auf der Startseite neu an.')
	).toBeVisible();
});

test('/de reaches no page without a German version', async ({ request }) => {
	for (const path of [
		'/de/help',
		'/de/courses/linux-basics/shell-basics/navigate',
		'/de/admin',
		'/de/app',
		'/de/api/feedback',
		'/de/legal/privacy'
	])
		expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
	const post = await request.post('/de/api/feedback', { data: 'x', maxRedirects: 0 });
	expect(post.status()).toBe(404);
});

test('German pricing, workshops and course pages', async ({ page }) => {
	await page.goto('/de/pricing');
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(page.getByRole('link', { name: 'English' }).first()).toHaveAttribute(
		'href',
		'/pricing'
	);

	// The form keeps posting the English values the server knows.
	await page.goto('/de/workshops');
	await expect(page.locator('input[name="format"][value="One day"]')).toHaveCount(1);
	await expect(
		page.locator('label', { has: page.locator('input[value="On site in Switzerland"]') })
	).not.toHaveText(/On site/);

	await page.goto('/de/courses/linux-basics');
	await expect(page.getByRole('link', { name: 'Kurse' }).first()).toHaveAttribute(
		'href',
		'/de/courses'
	);
});

test('German sign-in and sign-up pages link each other and the public pages link them', async ({
	page
}) => {
	await page.goto('/de/login');
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(page.getByRole('heading', { level: 1, name: 'Anmelden' })).toBeVisible();
	await expect(page.getByLabel('Passwort')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Vergessen?' })).toHaveAttribute(
		'href',
		'/de/forgot-password'
	);
	await expect(page.getByRole('link', { name: 'Kostenloses Konto erstellen' })).toHaveAttribute(
		'href',
		'/de/signup'
	);

	await page.goto('/de/signup');
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(page.getByRole('heading', { level: 1, name: 'Erstell dein Konto' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Konto erstellen' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Anmelden' })).toHaveAttribute(
		'href',
		/^\/de\/login\?next=/
	);

	await page.goto('/de/forgot-password');
	await expect(
		page.getByRole('heading', { level: 1, name: 'Passwort zurücksetzen' })
	).toBeVisible();

	await page.goto('/de');
	const header = page.getByRole('banner');
	await expect(header.getByRole('link', { name: 'Anmelden' })).toHaveAttribute(
		'href',
		'/de/login'
	);
	await expect(header.getByRole('link', { name: 'Kostenlos starten' })).toHaveAttribute(
		'href',
		'/de/signup'
	);
	await page.goto('/de/pricing');
	await expect(
		page.getByRole('main').getByRole('link', { name: 'Kostenlos starten' })
	).toHaveAttribute('href', '/de/signup');
});

test('the German sign-up form answers in German', async ({ page }) => {
	await page.goto('/de/signup');
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Name').fill('E2E');
	await page
		.getByLabel('Geschäftliche oder private E-Mail')
		.fill(`e2e-${Date.now()}@mailinator.com`);
	await page.getByLabel('Passwort').fill('e2e-password-123');
	await page.getByRole('checkbox', { name: /Ich akzeptiere die Nutzungsbedingungen/ }).check();
	await page.getByRole('button', { name: 'Konto erstellen' }).click();
	await expect(page.getByRole('alert')).toHaveText(
		'Wegwerfadressen nehmen wir nicht an. Verwende eine dauerhafte E-Mail-Adresse.'
	);
});
