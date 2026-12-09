import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { MAILPIT, emailCode, fromMail, login, open, signUp } from './helpers.ts';

const sql = postgres(process.env.DATABASE_URL!, { onnotice: () => {}, max: 2 });

/** Mail to `to` since `since` whose text matches `re`, after the server had time to send it. */
async function mailsTo(to: string, re: RegExp, since: number) {
	await new Promise((r) => setTimeout(r, 2_000));
	const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
	const { messages } = await r.json();
	const texts = await Promise.all(
		(messages ?? [])
			.filter((m: { Created: string }) => Date.parse(m.Created) >= since)
			.map(async (m: { ID: string }) => (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json())
	);
	return texts.filter((m) => re.test(m.Text));
}

async function sendCode(page: Page, to: string) {
	await page.getByLabel('New email').fill(to);
	await page.getByRole('button', { name: 'Send code' }).click();
}

test('a learner changes their email, signs in with the new one, and the old one is out', async ({
	page
}) => {
	const old = `e2e-move-${Date.now()}@example.test`;
	const next = `e2e-moved-${Date.now()}@example.test`;
	await signUp(page, old);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${old}`;
	// Another browser, signed in with the old mailbox.
	const other = randomUUID();
	await sql`INSERT INTO session (id, token, user_id, expires_at, created_at, updated_at)
		VALUES (${other}, ${randomUUID()}, ${u.id}, now() + interval '1 day', now(), now())`;

	await open(page, '/app/settings/account');
	const since = Date.now() - 1_000;
	await sendCode(page, next);
	const code = await fromMail(next, /new address:\s+(\d{6})/, since);
	await page.getByLabel(/Code from the mail/).fill(code);
	await page.getByRole('button', { name: 'Change email' }).click();
	await expect(page.getByText(/^Changed\./)).toBeVisible();
	await expect(page.getByText(next, { exact: true }).first()).toBeVisible();

	const [now] = await sql`SELECT email, email_verified FROM "user" WHERE id = ${u.id}`;
	expect(now).toEqual({ email: next, email_verified: true });
	expect(await sql`SELECT 1 FROM session WHERE id = ${other}`).toHaveLength(0);
	expect(await sql`SELECT 1 FROM session WHERE user_id = ${u.id}`).toHaveLength(1);
	expect(
		await sql`SELECT 1 FROM event WHERE user_id = ${u.id} AND name = 'email_changed'`
	).toHaveLength(1);
	// The old address learns of it, without the new address in full. No second welcome.
	expect(await fromMail(old, /now uses (\S+)\./, since)).toBe('e***@example.test');
	expect(await mailsTo(next, /Welcome/i, since)).toHaveLength(0);

	await page.context().clearCookies();
	await emailCode(page, next);
	await page.waitForURL('**/app**');

	await page.context().clearCookies();
	const before = Date.now() - 1_000;
	await open(page, '/login');
	await page.getByLabel('Email').fill(old);
	await page.getByRole('button', { name: 'Email me a code' }).click();
	await expect(page.getByText(`If ${old} has an account`)).toBeVisible();
	expect(await mailsTo(old, /sign-in code/, before)).toHaveLength(0);
});

test('a taken, throwaway or stale change does not happen and tells nothing about other accounts', async ({
	page
}) => {
	const me = `e2e-stay-${Date.now()}@example.test`;
	const taken = `e2e-taken-${Date.now()}@example.test`;
	const id = randomUUID();
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at) VALUES
		(${id}, 'Stays', ${me}, true, now(), now()),
		(${randomUUID()}, 'Taken', ${taken}, true, now(), now())`;
	await login(page, me, '/app/settings/account');

	await sendCode(page, 'someone@mailinator.com');
	await expect(page.getByRole('alert')).toHaveText(/Throwaway inboxes/);

	// The same answer as for a free address, and no mail to the account that has it.
	const since = Date.now() - 1_000;
	await sendCode(page, taken);
	await page.getByLabel(/Code from the mail/).fill('123456');
	await page.getByRole('button', { name: 'Change email' }).click();
	await expect(page.getByRole('alert')).toHaveText(/wrong or expired/);
	expect(await mailsTo(taken, /new address/, since)).toHaveLength(0);
	const [u] = await sql`SELECT email FROM "user" WHERE id = ${id}`;
	expect(u.email).toBe(me);

	// A session older than 10 minutes gets "Sign in again", in the page and in the API.
	await sql`UPDATE session SET created_at = now() - interval '11 minutes' WHERE user_id = ${id}`;
	await open(page, '/app/settings/account');
	await expect(page.getByRole('button', { name: 'Sign in again to change it' })).toBeVisible();
	await expect(page.getByLabel('New email')).toHaveCount(0);
	const { baseURL } = test.info().project.use;
	const r = await page.request.post('/api/auth/email-otp/request-email-change', {
		data: { newEmail: `e2e-api-${Date.now()}@example.test` },
		headers: { origin: baseURL! }
	});
	expect(r.status()).toBe(403);
	expect((await r.json()).code).toBe('SESSION_NOT_FRESH');
});
