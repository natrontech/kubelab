import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login } from './helpers.ts';

// The Makefile loads e2e/fixtures/pack: visibility org:e2e-pack-org.
const ORG = 'e2e-pack-org';
const COURSE = '/app/courses/e2e-private';
const TASK = '/app/learn/e2e-private/basics/namespace';

test('a private pack is hidden from the public and from non-members', async ({ page, request }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`INSERT INTO organization (id, name, slug, created_at)
		VALUES (${ORG}, 'E2E pack org', ${ORG}, now()) ON CONFLICT (id) DO NOTHING`;
	const [u] = await sql`SELECT id FROM "user" WHERE email = 'new@example.test'`;
	await sql`DELETE FROM member WHERE organization_id = ${ORG}`;
	try {
		expect((await request.get('/courses/e2e-private')).status()).toBe(404);
		expect(await (await request.get('/sitemap.xml')).text()).not.toContain('e2e-private');

		await login(page, 'new@example.test');
		await expect(page.getByText('Private e2e course')).toHaveCount(0);
		expect((await page.goto(COURSE))!.status()).toBe(404);
		expect((await page.goto(TASK))!.status()).toBe(404);

		await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
			VALUES (${`e2e-pack-${Date.now()}`}, ${ORG}, ${u.id}, 'member', now())`;
		await page.goto('/app');
		await expect(page.getByText('Private e2e course').first()).toBeVisible();
		expect((await page.goto(COURSE))!.status()).toBe(200);
		expect((await page.goto(TASK))!.status()).toBe(200);
		await expect(page.getByText(/Create the namespace `?e2e-pack-/)).toBeVisible();
	} finally {
		await sql`DELETE FROM member WHERE organization_id = ${ORG}`;
		await sql.end();
	}
});
