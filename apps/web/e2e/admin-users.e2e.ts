import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { MAILPIT, fromMail, login, open } from './helpers.ts';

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
		// A header and 25 accounts on the first page.
		await expect(rows).toHaveCount(26);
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

		await test.step('pages of 25', async () => {
			await page.getByRole('link', { name: 'Next' }).click();
			await expect(page).toHaveURL(/page=2/);
			await expect(page.getByRole('main')).toContainText(
				/26 to \d+ of \d+ accounts, newest first/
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

test('admins write a learner a personal mail, at most one a day', async ({ page }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const t = Date.now();
	const id = `e2e-outreach-${t}`;
	const email = `${id}@example.test`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'Ada Outreach', ${email}, true, now(), now())`;
	try {
		await login(page, ADMIN, `/admin/users/${id}`);
		const text = page.getByLabel('Message');
		// A draft to edit: their first name and the Pro question.
		await expect(page.getByLabel('Subject')).toHaveValue('How is KubeLab going?');
		await expect(text).toHaveValue(/^Hi Ada,/);
		await expect(text).toHaveValue(/Would Pro be useful to you\?/);
		await text.fill(`Hi Ada,\n\nhow is it going? Marker ${t}.`);
		await page.getByRole('button', { name: 'Send mail' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Confirm' }).click();
		await expect(page.getByText(`Mail sent to ${email}.`)).toBeVisible();

		expect(await fromMail(email, new RegExp(`(Marker ${t})`), t)).toBe(`Marker ${t}`);
		const r = await fetch(
			`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`
		);
		const [mail] = (await r.json()).messages;
		expect(mail.Subject).toBe('How is KubeLab going?');
		expect(mail.From.Address).toMatch(/@/);

		// The list keeps the subject, and the form waits a day.
		await expect(page.getByRole('list', { name: 'Mails sent' })).toContainText(
			'How is KubeLab going?'
		);
		await expect(page.getByText(/One mail a day per account/)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Send mail' })).toHaveCount(0);
		// The server refuses the second mail too, not only the page.
		const again = await page.request.post(`/admin/users/${id}?/mail`, {
			headers: { origin: new URL(page.url()).origin, 'x-sveltekit-action': 'true' },
			form: { subject: 'Again', text: 'Again' }
		});
		expect(await again.text()).toContain('This account got a mail from us today already.');
		const [row] = await sql`SELECT props FROM event WHERE name = 'admin_mail_user'
			AND props->>'user' = ${id}`;
		expect(row.props).toEqual({ user: id, subject: 'How is KubeLab going?' });

		await test.step('an unconfirmed address gets no form', async () => {
			await sql`UPDATE "user" SET email_verified = false WHERE id = ${id}`;
			await open(page, `/admin/users/${id}`);
			await expect(
				page.getByText('The email is not confirmed, so it may not be theirs.')
			).toBeVisible();
		});
	} finally {
		await sql`DELETE FROM event WHERE name = 'admin_mail_user' AND props->>'user' = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});
