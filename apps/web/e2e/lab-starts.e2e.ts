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

// Time before ready is free: a saved lab that breaks the cluster would hold a VM for
// 12 minutes on every start. Past 20 unready minutes an hour or 60 a day, only Start fresh
// after a failed start goes ahead. The learner is out of hours: a start the caps let
// through ends at the quota check, before it takes a VM.
test('labs that do not get ready hold a capped number of VM minutes', async ({ page }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const id = `e2e-unready-${randomUUID().slice(0, 8)}`;
	// A lab that held its VM from `from` to `to` minutes ago, ready `ready` minutes ago.
	const lab = async (from: number, to: number, ready: number | null, error: string | null) => {
		const ago = (m: number | null) => (m === null ? null : new Date(Date.now() - m * 60_000));
		const [e] = await sql`INSERT INTO environment (user_id, size, state, requested_at, ready_at,
				stopped_at, expires_at, error)
			VALUES (${id}, 'small', 'stopped', ${ago(from)}, ${ago(ready)}, ${ago(to)}, now(), ${error})
			RETURNING id`;
		await sql`INSERT INTO vm_assignment (user_id, environment_id, vm_id, started_at, ended_at)
			VALUES (${id}, ${e.id}, ${randomUUID()}, ${ago(from)}, ${ago(to)})`;
	};
	const start = async (fresh = false) => {
		const r = await page.request.post('/api/env', {
			data: { size: 'small', fresh },
			headers: { origin: new URL(page.url()).origin }
		});
		expect(r.status()).toBe(409);
		return (await r.json()).message as string;
	};
	const late = 'did not start in time';
	const orFresh = 'Try again later, or choose Start fresh to start without your saved lab.';
	try {
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id}, 'Unready', ${`${id}@example.test`}, true, now(), now())`;
		await lab(3000, 2800, 3000, null); // the free hours, long ago
		await lab(59, 45, 58, null); // ready after 1 minute: 13 ready minutes do not count
		await lab(44, 31, null, late);
		await login(page, `${id}@example.test`, '/');
		expect(await start()).not.toContain('Your lab starts took');

		for (const h of [5, 4, 3, 2]) await lab(h * 60, h * 60 - 12, null, late);
		expect(await start()).toBe(
			`Your lab starts took 62 minutes in the last 24 hours. ${orFresh}`
		);

		await lab(30, 17, null, late);
		expect(await start()).toBe(`Your lab starts took 27 minutes in the last hour. ${orFresh}`);
		expect(await start(true)).not.toContain('Your lab starts took');

		// Cancelled after a minute: not a failure, so Start fresh waits too.
		await lab(16, 15, null, null);
		expect(await start(true)).toBe(
			'Your lab starts took 28 minutes in the last hour. Try again later.'
		);
		// Cancelled after 6 minutes of restoring: the saved lab may be the cause.
		await lab(14, 8, null, null);
		expect(await start(true)).not.toContain('Your lab starts took');
	} finally {
		await sql`DELETE FROM vm_assignment WHERE user_id = ${id}`;
		await sql`DELETE FROM environment WHERE user_id = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});
