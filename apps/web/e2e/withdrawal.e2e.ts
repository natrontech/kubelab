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
