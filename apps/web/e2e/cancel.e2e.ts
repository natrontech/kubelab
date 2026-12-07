import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { captchaSolved, fromMail, open, signUp } from './helpers.ts';

test('anyone can cancel from the footer without signing in, and gets a confirmation', async ({
	page
}) => {
	const t = Date.now();
	const email = `e2e-cancel-anon-${t}@example.test`;
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		await open(page, '/de/pricing');
		await page
			.getByRole('contentinfo')
			.getByRole('link', { name: 'Verträge hier kündigen' })
			.click();
		await expect(page).toHaveURL(/\/de\/cancel$/);
		await expect(page.getByRole('button', { name: 'Jetzt kündigen' })).toBeVisible();

		await open(page, '/cancel');
		await page.getByLabel('Your name').fill('Erika Muster');
		await page.getByLabel('Email for the confirmation').fill(email);
		await page.getByLabel('Which contract?').fill('Pro yearly');
		await captchaSolved(page);
		await page.getByRole('button', { name: 'Cancel now' }).click();
		await expect(page.getByRole('heading', { name: 'Cancellation received' })).toBeVisible();
		await expect(page.getByText('We match it to your contract')).toBeVisible();

		const rows =
			await sql`SELECT subject, text FROM support_message WHERE from_address = ${email}`;
		expect(rows.map((r) => r.subject)).toEqual(['Cancellation: not matched']);
		expect(rows[0].text).toContain('Contract: Pro yearly');
		// Anyone can type any address here: support must not act on it unchecked.
		expect(rows[0].text).toContain('Sent signed out: nobody proved they own the address.');
		expect(
			await fromMail(email, /(We received your cancellation on .+\(Swiss time\)\.)/, t)
		).toBeTruthy();
	} finally {
		await sql`DELETE FROM support_message WHERE from_address = ${email}`;
		await sql.end();
	}
});

test('a signed-in learner cancels Pro on the spot', async ({ page }) => {
	test.skip(!process.env.STRIPE_SECRET_KEY, 'needs the Stripe env of make e2e');
	const t = Date.now();
	const email = `e2e-cancel-${t}@example.test`;
	const sub = `sub_cancel_${t}`;
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	try {
		await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${sub}, ${u.id}, 'cus_e2e', 'pro', 'active', 1, now() + interval '30 days')`;
		await open(page, '/app/settings/billing');
		await page.getByRole('link', { name: 'Cancel contracts here' }).click();
		await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
		await expect(page.getByRole('radio', { name: /^Pro, paid until/ })).toBeChecked();
		// A field that only one choice needs shows once that choice is checked.
		const radio = (name: string) => page.getByRole('radio', { name, exact: true });
		const fields = [
			page.getByLabel('Which contract?'),
			page.getByLabel('Reason', { exact: true }),
			page.getByLabel('Date', { exact: true })
		];
		for (const f of fields) await expect(f).toBeHidden();
		for (const r of ['Another contract', 'Extraordinary, for good cause', 'On this date'])
			await radio(r).check();
		for (const f of fields) await expect(f).toBeVisible();
		await page.getByRole('radio', { name: /^Pro, paid until/ }).check();
		await radio('Ordinary').check();
		await radio('As early as possible').check();
		for (const f of fields) await expect(f).toBeHidden();
		await page.getByLabel('Your name').fill('E2E Learner');
		await page.getByRole('button', { name: 'Cancel now' }).click();
		await expect(page.getByRole('heading', { name: 'Cancellation received' })).toBeVisible();
		await expect(
			page.getByText(/^The contract ends on .+ and does not renew\.$/)
		).toBeVisible();

		const [e] = await sql`SELECT props FROM event WHERE user_id = ${u.id} AND name = 'cancel'`;
		expect(e.props).toMatchObject({ contract: sub, type: 'ordinary', review: false });
		expect(
			await fromMail(email, /(The contract ends on .+ and does not renew\.)/, t)
		).toBeTruthy();
	} finally {
		await sql`DELETE FROM event WHERE user_id = ${u.id}`;
		await sql`DELETE FROM subscription WHERE id = ${sub}`;
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql.end();
	}
});
