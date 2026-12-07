import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login, open } from './helpers.ts';

const ADMIN = 'admin@example.test';

test('admins see every account without searching, newest first', async ({ page }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const t = Date.now();
	const id = `e2e-newest-${t}`;
	// A day ahead: accounts that other specs create meanwhile stay below it.
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, ${`E2E Newest ${t}`}, ${`${id}@example.test`}, false, now() + interval '1 day', now())`;
	// A fresh CI database holds about ten accounts: 50 old ones fill the first page and start a second.
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		SELECT ${id}::text || '-' || i, 'E2E Filler ' || i, ${id}::text || '-' || i || '@example.test', true,
			now() - interval '1 year', now()
		FROM generate_series(1, 50) i`;
	try {
		await login(page, ADMIN, '/admin/users');
		const rows = page.getByRole('table').getByRole('row');
		// A header and 50 accounts on the first page.
		await expect(rows).toHaveCount(51);
		await expect(rows.nth(1).getByRole('rowheader')).toContainText(`E2E Newest ${t}`);
		await expect(rows.nth(1)).toContainText('Unconfirmed');
		await expect(page.getByRole('columnheader', { name: 'Signed up' })).toHaveAttribute(
			'aria-sort',
			'descending'
		);
		for (const name of ['Plan', 'Last sign-in', 'Exercises solved', 'Lab hours this month'])
			await expect(page.getByRole('columnheader', { name })).toBeVisible();

		await test.step('a second click sorts oldest first', async () => {
			await page.getByRole('link', { name: 'Signed up' }).click();
			await expect(page).toHaveURL(/dir=asc/);
			await expect(page.getByRole('columnheader', { name: 'Signed up' })).toHaveAttribute(
				'aria-sort',
				'ascending'
			);
			await expect(page.getByText(`E2E Newest ${t}`)).toHaveCount(0);
		});

		await test.step('filters narrow the list and keep the sort', async () => {
			await open(page, '/admin/users?sort=signin');
			await page.getByLabel('Search', { exact: true }).fill(`E2E Newest ${t}`);
			await page.getByRole('button', { name: 'Apply' }).click();
			await expect(page).toHaveURL(/q=E2E/);
			await page.getByLabel('Email', { exact: true }).selectOption('no');
			await expect(page).toHaveURL(/verified=no/);
			await expect(page).toHaveURL(/sort=signin/);
			await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
			await expect(
				page.getByRole('row', { name: new RegExp(`E2E Newest ${t}`) })
			).toContainText('Never');
			await page.getByLabel('Plan', { exact: true }).selectOption('pro');
			await expect(page.getByText('No account matches these filters.')).toBeVisible();
			await page.getByRole('link', { name: 'Clear filters' }).click();
			await expect(page).toHaveURL(/\/admin\/users$/);
		});

		await test.step('pages of 50', async () => {
			await page.getByRole('link', { name: 'Next' }).click();
			await expect(page).toHaveURL(/page=2/);
			await expect(page.getByRole('main')).toContainText(
				/51 to \d+ of \d+ accounts, newest first/
			);
			await expect(page.getByRole('link', { name: 'Previous' })).toBeVisible();
		});

		await test.step('the list and the account page agree on the plan', async () => {
			// userPlans (SQL) against planFor: own Pro, Exam Pass, Free, staff and a workshop.
			for (const email of [
				'learner@example.test',
				'exam@example.test',
				'new@example.test',
				ADMIN,
				'teacher@example.test'
			]) {
				await open(page, `/admin/users?q=${encodeURIComponent(email)}`);
				const row = page.getByRole('row', {
					name: new RegExp(`(^|\\s)${email.replaceAll('.', '\\.')}\\s`)
				});
				const listed = await row.getByRole('cell').first().innerText();
				await row.getByRole('link').first().click();
				await page.waitForURL(/\/admin\/users\/[^/?]+$/);
				await expect(page.locator('dt:text-is("Plan") + dd'), email).toHaveText(listed);
			}
		});
	} finally {
		await sql`DELETE FROM "user" WHERE id LIKE ${`${id}%`}`;
		await sql.end();
	}
});
