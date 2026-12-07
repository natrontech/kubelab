import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { axe, login, open } from './helpers.ts';

const ROUTE = '/api/exercise/[action]';

// A body that is not JSON makes this endpoint throw a SyntaxError that quotes the body:
// an unexpected 500 with personal data in its message. If the endpoint ever answers 400
// instead, pick another way to throw.
const fail = (page: Page) =>
	page.request.post('/api/exercise/check', {
		headers: { origin: new URL(page.url()).origin, 'content-type': 'application/json' },
		data: Buffer.from('not json from ada@example.test')
	});

test('an unexpected server error is grouped without personal data and can be resolved', async ({
	page,
	browser
}) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const count = async () =>
		(
			await sql`SELECT count FROM server_error WHERE route = ${ROUTE} AND name = 'SyntaxError'`
		)[0]?.count ?? 0;
	const learner = await (await browser.newContext()).newPage();
	try {
		await login(learner, 'learner@example.test');
		const before = await count();

		await test.step('the error is recorded once per kind, scrubbed', async () => {
			expect((await fail(learner)).status()).toBe(500);
			await expect.poll(count).toBe(before + 1);
			const [row] = await sql`SELECT message FROM server_error WHERE route = ${ROUTE}
				AND name = 'SyntaxError'`;
			expect(row.message).toContain('is not valid JSON');
			expect(row.message).not.toMatch(/ada|example\.test|not json/);
		});

		await login(page, 'admin@example.test', '/admin');
		await page
			.getByRole('navigation', { name: 'Admin' })
			.getByRole('link', { name: 'Errors' })
			.click();
		const row = page
			.getByRole('row')
			.filter({ hasText: ROUTE })
			.filter({ hasText: 'SyntaxError' });

		await test.step('the admin resolves it and it leaves the open list', async () => {
			await expect(row).toContainText('500');
			await row.getByRole('button', { name: 'Resolve' }).click();
			await expect(row).toHaveCount(0);
			await page.getByRole('link', { name: 'All', exact: true }).click();
			await expect(page.getByRole('link', { name: 'All', exact: true })).toHaveAttribute(
				'aria-current',
				'page'
			);
			await expect(row).toContainText('Resolved');
		});

		await test.step('it opens again when it comes back', async () => {
			expect((await fail(learner)).status()).toBe(500);
			await expect.poll(count).toBe(before + 2);
			await open(page, '/admin/errors');
			await expect(row).not.toContainText('Resolved');
			await expect(row.getByRole('button', { name: 'Resolve' })).toBeVisible();
		});

		await test.step('an agent reads the open groups as JSON', async () => {
			const r = await page.request.get('/admin/errors', {
				headers: { accept: 'application/json' }
			});
			const { errors } = await r.json();
			expect(errors).toContainEqual(
				expect.objectContaining({
					route: ROUTE,
					name: 'SyntaxError',
					count: before + 2,
					resolved: null
				})
			);
			expect(JSON.stringify(errors)).not.toContain('ada@');
		});

		await test.step('the page is accessible', async () => {
			await axe(page, '/admin/errors?show=all');
		});
	} finally {
		await learner.context().close();
		await sql.end();
	}
});
