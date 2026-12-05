import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { loadContent } from '../src/lib/server/content.ts';
import { login, open } from './helpers.ts';

const courses = loadContent('../../content');

test('a trainer who creates a workshop gets a demo lab', async ({ page }) => {
	const title = `Demo lab ${Date.now()}`;
	await login(page, 'teacher@example.test');
	await open(page, '/app/teach');
	await page.getByLabel('Title').fill(title);
	await page.getByRole('button', { name: 'Create workshop' }).click();
	await page.waitForURL(/\/app\/teach\/[0-9a-f-]{36}$/);
	const id = page.url().split('/').at(-1)!;

	const sql = postgres(process.env.DATABASE_URL!);
	try {
		// The trainer is an instructor member, so planFor gives them the workshop plan.
		const rows = await sql`SELECT role FROM workshop_member WHERE workshop_id = ${id}`;
		const [w] = await sql`SELECT course_id FROM workshop WHERE id = ${id}`;
		const first = courses.find((c) => c.id === w.course_id)!.exercises[0];
		expect(rows.map((r) => r.role)).toEqual(['instructor']);
		// Instructors take no seat and are not participants.
		await expect(page.getByText('0 of 12')).toBeVisible();
		await page.getByRole('link', { name: 'Demo lab' }).click();
		await page.waitForURL(`**/app/learn/${first.id}`);
	} finally {
		await sql`DELETE FROM pool_reservation WHERE workshop_id = ${id}`;
		await sql`DELETE FROM workshop WHERE id = ${id}`;
		await sql.end();
	}
});
