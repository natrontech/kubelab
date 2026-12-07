import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { signId } from '../src/lib/server/token.ts';
import { captchaSolved, fromMail, MAILPIT, open } from './helpers.ts';

test('subscribe in the footer, confirm, unsubscribe', async ({ page }) => {
	const since = Date.now();
	const email = `news-${since}@example.test`;
	await open(page, '/pricing');
	const footer = page.getByRole('contentinfo');
	await footer.getByLabel('Email for the newsletter').fill(email);
	await captchaSolved(page);
	await footer.getByRole('button', { name: 'Subscribe' }).click();
	await expect(footer.getByText('Check your inbox and confirm')).toBeVisible();

	const link = await fromMail(email, /(https?:\/\/\S+\/newsletter\/confirm\?t=\S+)/, since);
	const sql = postgres(process.env.DATABASE_URL!);
	const pending = () =>
		sql`SELECT id, confirmed_at FROM newsletter_subscriber WHERE email = ${email}`;
	// Opening the link confirms nothing: mail scanners open links too.
	await open(page, link);
	expect((await pending())[0].confirmed_at).toBeNull();
	await page.getByRole('button', { name: 'Confirm' }).click();
	await expect(page.getByRole('heading', { name: 'You are subscribed' })).toBeVisible();
	const [row] = await pending();
	expect(row.confirmed_at).not.toBeNull();

	// A link with a changed id does nothing.
	await open(
		page,
		link.replace(/t=(.)/, (_, c) => `t=${c === '0' ? '1' : '0'}`)
	);
	await expect(page.getByRole('heading', { name: 'This link does not work' })).toBeVisible();

	// Subscribing again keeps the confirmation and mails nothing.
	await open(page, '/pricing');
	await footer.getByLabel('Email for the newsletter').fill(email);
	await captchaSolved(page);
	await footer.getByRole('button', { name: 'Subscribe' }).click();
	await expect(footer.getByText('Check your inbox and confirm')).toBeFocused();
	await page.waitForTimeout(1500); // subscribe() runs after the answer
	expect((await pending())[0].confirmed_at).toEqual(row.confirmed_at);
	const mails = await fetch(
		`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`
	);
	expect((await mails.json()).messages_count).toBe(1);

	const t = signId(process.env.NEWSLETTER_SECRET!, 'newsletter-unsubscribe', row.id);
	await open(page, `/newsletter/unsubscribe?t=${t}`);
	await page.getByRole('button', { name: 'Unsubscribe' }).click();
	await expect(page.getByRole('heading', { name: 'You are unsubscribed' })).toBeVisible();
	expect(await pending()).toHaveLength(0);
	await sql.end();
});

test('a sign-up on a German page gets a German mail and confirms in German', async ({ page }) => {
	const since = Date.now();
	const email = `news-de-${since}@example.test`;
	await open(page, '/de');
	await page.getByLabel('E-Mail für den Newsletter').fill(email);
	await captchaSolved(page);
	await page.getByRole('button', { name: 'Abonnieren' }).click();
	await expect(page.getByText('Schau in dein Postfach')).toBeVisible();
	const link = await fromMail(
		email,
		/KubeLab-Newsletter willst: (https?:\/\/\S+\/de\/newsletter\/confirm\?t=\S+)/,
		since
	);
	await open(page, link);
	await expect(page.locator('html')).toHaveAttribute('lang', 'de');
	await page.getByRole('button', { name: 'Bestätigen' }).click();
	await expect(page.getByRole('heading', { name: 'Du bist angemeldet' })).toBeVisible();
	await open(
		page,
		link.replace(/t=(.)/, (_, c) => `t=${c === '0' ? '1' : '0'}`)
	);
	await expect(page.getByRole('alert')).toHaveText('Dieser Link ist ungültig.');
});

test('a submit the server refused gets a new spam check', async ({ page }) => {
	await open(page, '/pricing');
	const footer = page.getByRole('contentinfo');
	await footer
		.getByLabel('Email for the newsletter')
		.fill(`news-again-${Date.now()}@example.test`);
	test.skip(!(await footer.locator('altcha-widget').count()), 'Runs with ALTCHA_HMAC_KEY set.');
	await captchaSolved(page);
	// The server uses the solution up, and the answer is a refusal, as after a rate limit.
	await page.route(
		'**/newsletter',
		async (route) => {
			await route.fetch();
			const data = JSON.stringify([{ code: 1 }, 'busy']);
			await route.fulfill({ json: { type: 'failure', status: 429, data } });
		},
		{ times: 1 }
	);
	await footer.getByRole('button', { name: 'Subscribe' }).click();
	await expect(footer.getByRole('alert')).toContainText('Too many');
	await captchaSolved(page);
	await footer.getByRole('button', { name: 'Subscribe' }).click();
	await expect(footer.getByText('Check your inbox and confirm')).toBeVisible();
});

test('a page with its own newsletter form shows no second one in the footer', async ({ page }) => {
	for (const [path, forms] of [
		['/newsletter', 1],
		['/', 1],
		['/de', 1],
		['/pricing', 1]
	] as const) {
		await open(page, path);
		await expect(page.getByRole('button', { name: /^(Subscribe|Abonnieren)$/ })).toHaveCount(
			forms
		);
	}
});
