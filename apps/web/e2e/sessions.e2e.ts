import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login, open, signUp } from './helpers.ts';

test('a learner sees where they are signed in and signs out everywhere else', async ({
	page,
	browser
}) => {
	const t = Date.now();
	const email = `e2e-devices-${t}@example.test`;
	await signUp(page, email);
	// The same account on a second browser.
	const other = await browser.newContext();
	const p2 = await other.newPage();
	await login(p2, email);

	await open(page, '/app/settings/security');
	const card = page.getByRole('region', { name: 'Signed-in devices' });
	await expect(card.getByRole('listitem')).toHaveCount(2);
	await expect(card.getByText('This device')).toHaveCount(1);
	await card.getByRole('button', { name: 'Sign out everywhere else' }).click();
	await expect(card.getByText('You are signed out everywhere else.')).toBeVisible();
	await expect(card.getByRole('listitem')).toHaveCount(1);

	await p2.goto('/app/settings/security');
	await p2.waitForURL('**/login**');
	await other.close();
});

test('an account signed in on many browsers lists this device and the ten latest', async ({
	page
}) => {
	const t = Date.now();
	const email = `e2e-many-devices-${t}@example.test`;
	await signUp(page, email);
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
