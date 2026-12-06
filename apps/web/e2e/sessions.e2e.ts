import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { PASSWORD, login, open, signUp } from './helpers.ts';

test('a learner sees where they are signed in and signs out everywhere else', async ({
	page,
	browser
}) => {
	const t = Date.now();
	const email = `e2e-devices-${t}@example.test`;
	const password = `${PASSWORD}-${t}`;
	await signUp(page, email, password);
	// The same account on a second browser.
	const other = await browser.newContext();
	const p2 = await other.newPage();
	await login(p2, email, password);

	// A browser trusted to skip the two-factor code.
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const trust = `trust-device-e2e-${t}`;
	await sql`INSERT INTO verification (id, identifier, value, expires_at, created_at, updated_at)
		VALUES (${trust}, ${trust}, ${u.id}, now() + interval '30 days', now(), now())`;

	await open(page, '/app/settings/security');
	const card = page.getByRole('region', { name: 'Signed-in devices' });
	await expect(card.getByRole('listitem')).toHaveCount(2);
	await expect(card.getByText('This device')).toHaveCount(1);
	await card.getByRole('button', { name: 'Sign out everywhere else' }).click();
	await expect(card.getByText('You are signed out everywhere else.')).toBeVisible();
	await expect(card.getByRole('listitem')).toHaveCount(1);
	expect(await sql`SELECT 1 FROM verification WHERE id = ${trust}`).toHaveLength(0);
	await sql.end();

	await p2.goto('/app/settings/security');
	await p2.waitForURL('**/login**');
	await other.close();
});

test('an account signed in on many browsers lists this device and the ten latest', async ({
	page
}) => {
	const t = Date.now();
	const email = `e2e-many-devices-${t}@example.test`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	// Twelve other browsers, all more recent than this one.
	for (let i = 0; i < 12; i++)
		await sql`INSERT INTO session (id, token, user_id, expires_at, created_at, updated_at, user_agent)
			VALUES (${`s-${t}-${i}`}, ${`tok-${t}-${i}`}, ${u.id}, now() + interval '7 days',
				now(), now() + interval '1 minute', 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0')`;
	await sql.end();

	await open(page, '/app/settings/security');
	const card = page.getByRole('region', { name: 'Signed-in devices' });
	await expect(card.getByRole('listitem')).toHaveCount(10);
	await expect(card.getByRole('listitem').first()).toContainText('This device');
	await expect(card.getByText('3 more browsers are signed in.')).toBeVisible();
});

test('"Email me a link" says so when the link could not go out', async ({ page, request }) => {
	test.setTimeout(120_000);
	const t = Date.now();
	const email = `e2e-nolink-${t}@example.test`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	// No password: the account signs in by email link or GitHub.
	await sql`DELETE FROM account WHERE user_id = ${u.id} AND provider_id = 'credential'`;
	await sql.end();
	// Five auth mails an hour per inbox and network, and sign-up sent one. Three more
	// through the API, which allows 3 a minute per address, shared with parallel specs.
	const origin = new URL(page.url()).origin;
	for (let sent = 0; sent < 3;) {
		const r = await request.post('/api/auth/request-password-reset', {
			headers: { origin },
			data: { email, redirectTo: '/reset-password' }
		});
		if (r.ok()) sent++;
		else await page.waitForTimeout(10_000);
	}
	const refused = page.getByText('We could not send the link right now');
	const sent = page.getByText(`We sent a link to ${email}`);
	for (let i = 0; i < 3 && !(await refused.isVisible()); i++) {
		await open(page, '/app/settings/account');
		await page.getByRole('button', { name: 'Email me a link' }).click();
		await expect(refused.or(sent)).toBeVisible();
	}
	await expect(refused).toBeVisible();
});
