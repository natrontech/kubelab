import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { PASSWORD, fromMail, signUp } from './helpers.ts';

// Lifecycle mail. /api/dev/mail-jobs runs the reminder jobs at a given time (dev only).
test('streak and workshop reminders go out once', async ({ page, request }) => {
	const email = `e2e-mail-${Date.now()}@example.test`;
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	const at = new Date(Date.now() + 2 * 86400_000);
	at.setUTCHours(19, 0, 0, 0);
	const day = (n: number) => new Date(at.getTime() - n * 86400_000);

	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	await sql`INSERT INTO xp_event (user_id, amount, reason, created_at)
		VALUES (${u.id}, 1, 'e2e', ${day(1)}), (${u.id}, 1, 'e2e', ${day(2)})`;
	const [w] =
		await sql`INSERT INTO workshop (owner_id, title, code, course_id, seats, starts_at, ends_at)
		VALUES (${u.id}, 'E2E reminder', ${`E2E-${Date.now()}`}, 'kubernetes-basics', 5,
			${new Date(at.getTime() + 3600_000)}, ${new Date(at.getTime() + 4 * 3600_000)}) RETURNING id`;
	await sql`INSERT INTO workshop_member (workshop_id, user_id) VALUES (${w.id}, ${u.id})`;

	const run = async () => (await request.get(`/api/dev/mail-jobs?at=${at.toISOString()}`)).json();
	const first = await run();
	expect(first.streak).toBeGreaterThanOrEqual(1);
	expect(first.workshop).toBeGreaterThanOrEqual(1);
	expect(await fromMail(email, /(One exercise before midnight UTC)/)).toBeTruthy();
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
