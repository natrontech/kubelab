import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login } from './helpers.ts';

// Starting and stopping before the lab is ready costs no minutes, but each start
// claims a warm VM that then needs a rebuild. Past the hourly cap the next start waits.
test('a learner who starts too many labs in an hour waits', async ({ page }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const id = `e2e-starts-${randomUUID().slice(0, 8)}`;
	try {
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id}, 'Starts', ${`${id}@example.test`}, true, now(), now())`;
		for (let i = 0; i < 20; i++)
			await sql`INSERT INTO environment (user_id, size, state, requested_at, stopped_at, expires_at, last_activity_at)
				VALUES (${id}, 'small', 'stopped', now() - interval '30 minutes', now() - interval '29 minutes',
					now() + interval '1 hour', now())`;
		await login(page, `${id}@example.test`, '/');
		const start = await page.request.post('/api/env', {
			data: { size: 'small' },
			headers: { origin: new URL(page.url()).origin }
		});
		expect(start.status()).toBe(409);
		expect((await start.json()).message).toBe(
			'You started 20 labs in the last hour. Wait a few minutes, then start again.'
		);
	} finally {
		await sql`DELETE FROM environment WHERE user_id = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});
