import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { login } from './helpers.ts';

// Events behind the feature table on /admin/insights. Fixed props, nothing personal.
test('a learner leaves course, search, hint and solution events', async ({ page }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const id = randomUUID();
	const email = `events-${id}@example.test`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'Events learner', ${email}, true, now(), now())`;
	const events = async () =>
		(
			await sql<{ name: string; props: unknown }[]>`SELECT name, props FROM event
				WHERE user_id = ${id} AND name IN ('course_open', 'search_open', 'hint_open', 'solution_view')
				ORDER BY created_at`
		).map((e) => [e.name, e.props]);
	try {
		await login(page, email, '/app/courses/kubernetes-basics');
		// A fresh dev server can reload the page once: at least one, not exactly one.
		await expect.poll(events).toContainEqual(['course_open', { course: 'kubernetes-basics' }]);

		await page.getByRole('button', { name: 'Search courses and exercises' }).click();
		await expect.poll(events).toContainEqual(['search_open', {}]);

		// The API the exercise page calls; this test stays off the lab page.
		const exercise = 'kubernetes-basics/first-steps/run-pod';
		const origin = new URL(page.url()).origin;
		for (const action of ['hint', 'solution']) {
			const r = await page.request.post(`/api/exercise/${action}`, {
				headers: { origin },
				data: { id: exercise, index: 0 }
			});
			expect(r.status(), action).toBe(200);
		}
		expect(
			(await events()).filter(([name]) => name === 'hint_open' || name === 'solution_view')
		).toEqual([
			['hint_open', { exercise, hint: 0 }],
			['solution_view', { exercise }]
		]);
	} finally {
		await sql`DELETE FROM event WHERE user_id = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});
