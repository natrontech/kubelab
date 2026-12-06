import { expect, test } from '@playwright/test';
import { MAILPIT } from './helpers.ts';

/** The newest mail to `to` whose subject matches, from Mailpit. */
async function mail(to: string, subject: RegExp) {
	for (let i = 0; i < 30; i++) {
		const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
		const hit = (await r.json()).messages?.find((x: { Subject: string }) =>
			subject.test(x.Subject)
		);
		if (hit)
			return (await (await fetch(`${MAILPIT}/api/v1/message/${hit.ID}`)).json()) as {
				Text: string;
				HTML: string;
			};
		await new Promise((r) => setTimeout(r, 500));
	}
	throw new Error(`no mail for ${to} matching ${subject}`);
}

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
		'/de/legal/nope'
	])
		expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
	const post = await request.post('/de/api/feedback', { data: 'x', maxRedirects: 0 });
	expect(post.status()).toBe(404);
});

test('German pricing, workshops and course pages', async ({ page }) => {
	// A trailing slash finds the German page too.
	await page.goto('/de/pricing/');
	await expect(page).toHaveURL(/\/de\/pricing$/);
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(page.getByText('Klein, Mittel').first()).toBeAttached();
	// The offers need Stripe prices: CI runs without them, and then the page has none.
	const ld = page.locator('script[type="application/ld+json"]');
	if (await ld.count())
		expect((await ld.allTextContents()).join()).toMatch(/"url":"[^"]*\/de\/pricing"/);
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
	// The course itself is English: screen readers switch voice for it.
	await expect(page.getByRole('heading', { level: 1 })).toHaveAttribute('lang', 'en');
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
	await expect(page.getByLabel('Passwort', { exact: true })).toBeVisible();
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
	await page.getByLabel('Passwort', { exact: true }).fill('e2e-password-123');
	await page.getByRole('checkbox', { name: /Ich akzeptiere die Nutzungsbedingungen/ }).check();
	await page.getByRole('button', { name: 'Konto erstellen' }).click();
	await expect(page.getByRole('alert')).toHaveText(
		'Wegwerfadressen nehmen wir nicht an. Verwende eine dauerhafte E-Mail-Adresse.'
	);
});

test('a German sign-up gets German mail, also when an English page asks for it later', async ({
	page
}) => {
	const email = `e2e-de-signup-${Date.now()}@example.test`;
	await page.goto('/de/signup');
	await page.waitForLoadState('networkidle');
	await page.getByLabel('Name').fill('E2E');
	await page.getByLabel('Geschäftliche oder private E-Mail').fill(email);
	await page.getByLabel('Passwort', { exact: true }).fill('e2e-password-123');
	await page.getByRole('checkbox', { name: /Ich akzeptiere die Nutzungsbedingungen/ }).check();
	await page.getByRole('button', { name: 'Konto erstellen' }).click();
	await page.waitForURL(/\/de\/check-email(\?|$)/);
	await expect(page.getByText(email)).toBeVisible();

	const confirm = await mail(email, /^Bestätige deine E-Mail-Adresse für KubeLab$/);
	expect(confirm.HTML).toContain('<html lang="de">');
	expect(confirm.HTML).toContain('KubeLab von Natron Tech AG, Bern, Schweiz.');
	await page.goto(/(https?:\/\/\S+\/de\/confirm-email\S+)/.exec(confirm.Text)![1]);
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await page.getByRole('button', { name: 'E-Mail-Adresse bestätigen' }).click();
	await page.waitForURL('**/app**');
	const hello = await mail(email, /^Willkommen bei KubeLab$/);
	expect(hello.HTML).toContain('<html lang="de">');
	expect(hello.Text).toContain('Welche Mails du bekommst');

	// /api/auth URLs carry no /de: the language stored at sign-up picks the mail.
	const origin = new URL(process.env.ORIGIN ?? 'http://localhost:5173').origin;
	const res = await page.request.post('/api/auth/sign-in/magic-link', {
		headers: { origin },
		data: { email, callbackURL: '/app' }
	});
	expect(res.ok()).toBe(true);
	const link = await mail(email, /^Dein Anmeldelink für KubeLab$/);
	expect(link.Text).toContain('Der Link ist 5 Minuten gültig.');
	expect(link.Text).toContain('/de/sign-in-link?token=');
	expect(link.HTML).toContain('<html lang="de">');
});

test('German legal pages, linked from the German footer', async ({ page }) => {
	await page.goto('/de/legal/terms');
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await expect(
		page.getByRole('heading', { level: 1, name: 'Nutzungsbedingungen' })
	).toBeVisible();
	await expect(page.getByText('Vertrag hier widerrufen').first()).toBeVisible();
	const footer = page.getByRole('contentinfo');
	await footer.getByRole('link', { name: 'Datenschutz', exact: true }).click();
	await expect(page).toHaveURL(/\/de\/legal\/privacy$/);
	await expect(
		page.getByRole('heading', { level: 1, name: 'Datenschutzerklärung' })
	).toBeVisible();
	await page.getByRole('banner').getByRole('link', { name: 'English' }).click();
	await expect(page).toHaveURL(/\/legal\/privacy$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Privacy policy' })).toBeVisible();
});
