import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login } from './helpers.ts';

const FIRST = '/app/learn/kubernetes-basics/introduction/get-kubectl-version';

test('a new chapter opens with its concept cards once, and reading starts no lab', async ({
	page
}) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const id = `e2e-concepts-${Date.now()}`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'E2E Reader', ${`${id}@example.test`}, true, now(), now())`;
	try {
		await page.context().clearCookies({ name: 'concepts' });
		await login(page, `${id}@example.test`, FIRST);
		await expect(page).toHaveURL(/\/app\/concepts\/kubernetes-basics\/introduction$/);
		const h1 = page.getByRole('heading', { level: 1 });
		await expect(h1).toHaveText('A cluster is a team of machines');
		await expect(page.getByText('Reading uses no lab time.')).toBeVisible();
		// Continue builds the diagram first, then the next card; Back and the arrow keys step too.
		const next = page.getByRole('button', { name: 'Continue' });
		await next.click();
		await next.click();
		await expect(h1).toHaveText('A cluster is a team of machines');
		await next.click();
		await expect(h1).toHaveText('kubectl talks to the API server');
		await page.keyboard.press('ArrowLeft');
		await expect(h1).toHaveText('A cluster is a team of machines');
		await expect(page.getByRole('link', { name: 'Skip to the exercises' })).toHaveAttribute(
			'href',
			FIRST
		);
		// Read once: the exercise opens without the detour now. No request here starts a lab.
		const again = await page.request.get(FIRST, { maxRedirects: 0 });
		expect(again.status()).toBe(200);
		const [{ n }] = await sql`SELECT count(*)::int AS n FROM environment WHERE user_id = ${id}`;
		expect(n).toBe(0);
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});
