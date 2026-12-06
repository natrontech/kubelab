import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { PASSWORD, fromMail, open, signUp } from './helpers.ts';

test('a learner withdraws an hour pack in its first 14 days', async ({ page }) => {
	test.skip(!process.env.STRIPE_SECRET_KEY, 'needs the Stripe env of make e2e');
	const t = Date.now();
	const email = `e2e-withdraw-${t}@example.test`;
	const pack = `cs_withdraw_${t}`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	try {
		// stripe-mock reports the payment as 0, so nothing is refunded; the sandbox test covers money.
		await sql`INSERT INTO lab_pack (id, user_id, minutes, bought_at, expires_at, payment_intent)
			VALUES (${pack}, ${u.id}, 1200, now(), now() + interval '365 days', ${`pi_withdraw_${t}`})`;
		await open(page, '/app/settings/billing');
		const section = page.getByRole('region', { name: 'Withdraw within 14 days' });
		const ask = section.getByRole('button', { name: 'Withdraw from contract here' });
		await expect(ask).toHaveAttribute('aria-expanded', 'false');
		await ask.click();
		await expect(ask).toHaveAttribute('aria-expanded', 'true');
		await expect(section.getByText(email)).toBeVisible();
		await section.getByRole('button', { name: 'Confirm withdrawal' }).click();
		await expect(
			page.getByRole('status').filter({ hasText: 'Withdrawal received' })
		).toBeVisible();
		await expect(section).toHaveCount(0);

		expect(
			await sql`SELECT 1 FROM lab_pack WHERE id = ${pack} AND expires_at > now()`
		).toHaveLength(0);
		const events =
			await sql`SELECT props FROM event WHERE user_id = ${u.id} AND name = 'withdraw'`;
		expect(events.map((e) => e.props.purchase)).toEqual([pack]);
		expect(
			await fromMail(email, /(We received your withdrawal on .+\(Swiss time\))/, t)
		).toBeTruthy();

		// A second request finds nothing left to withdraw.
		const again = await page.request.post('/api/billing/withdraw', {
			data: { id: pack },
			headers: { origin: new URL(page.url()).origin }
		});
		expect(again.status()).toBe(409);
	} finally {
		await sql`DELETE FROM event WHERE user_id = ${u.id}`;
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql.end();
	}
});

test('a pass bought ahead counts only from its own start', async ({ page }) => {
	const t = Date.now();
	const email = `e2e-pass-ahead-${t}@example.test`;
	const pass = `pass_cs_ahead_${t}`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	try {
		// The pass before it was withdrawn, so this one starts in 90 days.
		await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${pass}, ${u.id}, 'cus_e2e', 'pass', 'paid', 1, now() + interval '180 days')`;
		await open(page, '/app/settings/billing');
		await expect(page.getByText(/of 2 h used/)).toBeVisible();
		await sql`UPDATE subscription SET current_period_end = now() + interval '89 days' WHERE id = ${pass}`;
		await open(page, '/app/settings/billing');
		await expect(page.getByText(/of 60 h used/)).toBeVisible();
	} finally {
		await sql`DELETE FROM subscription WHERE user_id = ${u.id}`;
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql.end();
	}
});

test('a learner who signed up in German sees the withdrawal in German', async ({ page }) => {
	test.skip(!process.env.STRIPE_SECRET_KEY, 'needs the Stripe env of make e2e');
	const t = Date.now();
	const email = `e2e-withdraw-de-${t}@example.test`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	try {
		await sql`UPDATE "user" SET locale = 'de' WHERE id = ${u.id}`;
		await sql`INSERT INTO lab_pack (id, user_id, minutes, bought_at, expires_at, payment_intent)
			VALUES (${`cs_withdraw_de_${t}`}, ${u.id}, 1200, now(), now() + interval '365 days', ${`pi_withdraw_de_${t}`})`;
		await open(page, '/app/settings/billing');
		const section = page.getByRole('region', { name: 'Widerruf innert 14 Tagen' });
		await expect(section.getByText(/Lab-Stunden/)).toBeVisible();
		await section.getByRole('button', { name: 'Vertrag hier widerrufen' }).click();
		await expect(section.getByRole('button', { name: 'Widerruf bestätigen' })).toBeVisible();
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql.end();
	}
});
