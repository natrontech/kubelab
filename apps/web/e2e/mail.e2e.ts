import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { MAILPIT, PASSWORD, fromMail, open, signUp } from './helpers.ts';
import { signId } from '../src/lib/server/token.ts';

// Lifecycle mail. /api/dev/mail-jobs runs the reminder jobs at a given time (dev only).
test('streak and workshop reminders go out once', async ({ page, request }) => {
	const email = `e2e-mail-${Date.now()}@example.test`;
	const zone = page.waitForResponse((r) => r.url().endsWith('/app/timezone'));
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	await zone;
	const at = new Date(Date.now() + 2 * 86400_000);
	at.setUTCHours(19, 0, 0, 0);
	const day = (n: number) => new Date(at.getTime() - n * 86400_000);

	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	await sql`INSERT INTO xp_event (user_id, amount, reason, created_at)
		VALUES (${u.id}, 1, 'e2e', ${day(1)}), (${u.id}, 1, 'e2e', ${day(2)})`;
	const run = async () => (await request.get(`/api/dev/mail-jobs?at=${at.toISOString()}`)).json();
	const streaks = async () =>
		(await sql`SELECT 1 FROM event WHERE user_id = ${u.id} AND name = 'mail_streak'`).length;
	// 19:00 UTC is 11:00 in Los Angeles: too early in the learner's day for a reminder.
	await sql`UPDATE user_pref SET timezone = 'America/Los_Angeles' WHERE user_id = ${u.id}`;
	expect((await run()).error).toBeUndefined();
	expect(await streaks()).toBe(0);
	await sql`DELETE FROM user_pref WHERE user_id = ${u.id}`;
	const [w] =
		await sql`INSERT INTO workshop (owner_id, title, code, course_id, seats, starts_at, ends_at)
		VALUES (${u.id}, 'E2E reminder', ${`E2E-${Date.now()}`}, 'kubernetes-basics', 5,
			${new Date(at.getTime() + 3600_000)}, ${new Date(at.getTime() + 4 * 3600_000)}) RETURNING id`;
	await sql`INSERT INTO workshop_member (workshop_id, user_id) VALUES (${w.id}, ${u.id})`;

	const first = await run();
	expect(first.streak).toBeGreaterThanOrEqual(1);
	expect(first.workshop).toBeGreaterThanOrEqual(1);
	expect(await fromMail(email, /(You learned yesterday and the day before\.)/)).toBeTruthy();
	expect(await fromMail(email, /(Your workshop starts on)/)).toBeTruthy();
	const [{ n }] = await sql`SELECT count(*)::int AS n FROM event
		WHERE user_id = ${u.id} AND name IN ('mail_streak', 'mail_workshop')`;
	await run();
	const [{ n: again }] = await sql`SELECT count(*)::int AS n FROM event
		WHERE user_id = ${u.id} AND name IN ('mail_streak', 'mail_workshop')`;
	expect(again).toBe(n);
	await sql`DELETE FROM workshop WHERE id = ${w.id}`;
	await sql.end();
});

test.describe('in Tokyo', () => {
	test.use({ timezoneId: 'Asia/Tokyo' });
	test('the browser time zone counts until the learner picks one', async ({ page }) => {
		const email = `e2e-zone-${Date.now()}@example.test`;
		const sent = () => page.waitForResponse((r) => r.url().endsWith('/app/timezone'));
		const first = sent();
		await signUp(page, email, `${PASSWORD}-${Date.now()}`);
		expect((await first).status()).toBe(204);
		const sql = postgres(process.env.DATABASE_URL!);
		const zone = async () =>
			(
				await sql`SELECT p.timezone FROM user_pref p JOIN "user" u ON u.id = p.user_id
					WHERE u.email = ${email}`
			)[0]?.timezone;
		expect(await zone()).toBe('Asia/Tokyo');
		// A workshop participant may only see /join and the exercise page, outside /app.
		await sql`DELETE FROM user_pref WHERE user_id = (SELECT id FROM "user" WHERE email = ${email})`;
		const joined = sent();
		await page.goto('/join/DEMO-2026');
		expect((await joined).status()).toBe(204);
		expect(await zone()).toBe('Asia/Tokyo');
		// A zone chosen in Settings, Profile stays.
		await sql`UPDATE user_pref SET timezone = 'Europe/Zurich'
			WHERE user_id = (SELECT id FROM "user" WHERE email = ${email})`;
		const again = sent();
		await page.reload();
		expect((await again).status()).toBe(204);
		expect(await zone()).toBe('Europe/Zurich');
		await sql.end();
	});
});

test('a learner who signed up in German gets the reminders in German', async ({
	page,
	request
}) => {
	const email = `e2e-mail-de-${Date.now()}@example.test`;
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	const at = new Date(Date.now() + 3 * 86400_000);
	at.setUTCHours(19, 0, 0, 0);
	const day = (n: number) => new Date(at.getTime() - n * 86400_000);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`UPDATE "user" SET locale = 'de' WHERE email = ${email} RETURNING id`;
	// 19:00 UTC is 20:00 in Zurich, after the 17:00 reminder hour. The browser reports the
	// machine's own zone, which may be hours behind.
	await sql`INSERT INTO user_pref (user_id, timezone) VALUES (${u.id}, 'Europe/Zurich')
		ON CONFLICT (user_id) DO UPDATE SET timezone = excluded.timezone`;
	await sql`INSERT INTO xp_event (user_id, amount, reason, created_at)
		VALUES (${u.id}, 1, 'e2e', ${day(1)}), (${u.id}, 1, 'e2e', ${day(2)})`;
	const [w] =
		await sql`INSERT INTO workshop (owner_id, title, code, course_id, seats, starts_at, ends_at)
		VALUES (${u.id}, 'E2E Erinnerung', ${`E2E-DE-${Date.now()}`}, 'kubernetes-basics', 5,
			${new Date(at.getTime() + 3600_000)}, ${new Date(at.getTime() + 4 * 3600_000)}) RETURNING id`;
	await sql`INSERT INTO workshop_member (workshop_id, user_id) VALUES (${w.id}, ${u.id})`;
	expect(
		(await (await request.get(`/api/dev/mail-jobs?at=${at.toISOString()}`)).json()).error
	).toBeUndefined();
	expect(await fromMail(email, /(Du hast gestern und vorgestern gelernt\.)/)).toBeTruthy();
	expect(await fromMail(email, /(Dein Workshop beginnt am)/)).toBeTruthy();
	await sql`DELETE FROM workshop WHERE id = ${w.id}`;
	await sql.end();
});

test('a withdrawal receipt that failed to send goes out from the mail job, once', async ({
	page,
	request
}) => {
	const email = `e2e-receipt-${Date.now()}@example.test`;
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const purchase = `pass_e2e_${Date.now()}`;
	const props = {
		purchase,
		kind: 'pass',
		refund: 0,
		currency: 'chf',
		contract: 'Exam Pass',
		bought: new Date(Date.now() - 2 * 86400_000).toISOString()
	};
	await sql`INSERT INTO event (user_id, name, props, created_at)
		VALUES (${u.id}, 'withdraw', ${sql.json(props)}, now() - interval '10 minutes')`;
	const run = async () => (await request.get('/api/dev/mail-jobs')).json();
	expect((await run()).withdrawal).toBeGreaterThanOrEqual(1);
	expect(await fromMail(email, /(Contract: Exam Pass, bought on)/)).toBeTruthy();
	await run();
	const [{ n }] = await sql`SELECT count(*)::int AS n FROM event
		WHERE user_id = ${u.id} AND name = 'mail_withdraw' AND props->>'purchase' = ${purchase}`;
	expect(n).toBe(1);
	await sql.end();
});

test('a reminder unsubscribes with one click, without a sign-in', async ({
	page,
	request,
	browser
}) => {
	const email = `e2e-unsub-${Date.now()}@example.test`;
	const zone = page.waitForResponse((r) => r.url().endsWith('/app/timezone'));
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	await zone;
	const at = new Date(Date.now() + 4 * 86400_000);
	at.setUTCHours(19, 0, 0, 0);
	const day = (n: number) => new Date(at.getTime() - n * 86400_000);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	await sql`UPDATE user_pref SET timezone = 'UTC' WHERE user_id = ${u.id}`;
	await sql`INSERT INTO xp_event (user_id, amount, reason, created_at)
		VALUES (${u.id}, 1, 'e2e', ${day(1)}), (${u.id}, 1, 'e2e', ${day(2)})`;
	await request.get(`/api/dev/mail-jobs?at=${at.toISOString()}`);

	// The streak mail carries RFC 8058 headers with the same signed link as its footer.
	const url = await fromMail(email, /Unsubscribe: (\S+\/mail\/unsubscribe\?t=\S+)/);
	const { messages } = await (
		await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)
	).json();
	const headers = await Promise.all(
		messages.map(async (m: { ID: string }) =>
			(await fetch(`${MAILPIT}/api/v1/message/${m.ID}/headers`)).json()
		)
	);
	const streak = headers.find((h) => h['List-Unsubscribe']?.[0] === `<${url}>`);
	expect(streak?.['List-Unsubscribe-Post']).toEqual(['List-Unsubscribe=One-Click']);

	// What a mail provider sends: a POST without a session.
	const post = await request.post(url, { form: { 'List-Unsubscribe': 'One-Click' } });
	expect(post.status()).toBe(200);
	const prefs = async () =>
		(await sql`SELECT streak_mail, workshop_mail FROM user_pref WHERE user_id = ${u.id}`)[0];
	expect(await prefs()).toEqual({ streak_mail: false, workshop_mail: true });

	// A person presses the button on the page, in the mail's language.
	const anon = await browser.newContext();
	const p = await anon.newPage();
	const t = signId(process.env.NEWSLETTER_SECRET!, 'mail-unsubscribe', `workshop:${u.id}`);
	await open(p, `/de/mail/unsubscribe?t=${t}`);
	await p.getByRole('button', { name: 'Abmelden' }).click();
	await expect(p.getByRole('heading', { name: 'Abgemeldet' })).toBeVisible();
	expect(await prefs()).toEqual({ streak_mail: false, workshop_mail: false });

	// A forged link does nothing.
	await open(p, `/mail/unsubscribe?t=streak:${u.id}.forged`);
	await expect(p.getByRole('heading', { name: 'This link does not work' })).toBeVisible();
	await anon.close();
	await sql.end();
});
