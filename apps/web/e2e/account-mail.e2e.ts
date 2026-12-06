import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { PASSWORD, fromMail, open, signUp } from './helpers.ts';

test('a German learner gets the withdrawal receipt in German', async ({ page }) => {
	test.skip(!process.env.STRIPE_SECRET_KEY, 'needs the Stripe env of make e2e');
	const t = Date.now();
	const email = `e2e-widerruf-${t}@example.test`;
	const pack = `cs_widerruf_${t}`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`UPDATE "user" SET locale = 'de' WHERE email = ${email} RETURNING id`;
	try {
		await sql`INSERT INTO lab_pack (id, user_id, minutes, bought_at, expires_at, payment_intent)
			VALUES (${pack}, ${u.id}, 1200, now(), now() + interval '365 days', ${`pi_widerruf_${t}`})`;
		await open(page, '/app/settings/billing');
		const res = await page.request.post('/api/billing/withdraw', {
			data: { id: pack },
			headers: { origin: new URL(page.url()).origin }
		});
		expect(res.status()).toBe(200);
		expect(
			await fromMail(
				email,
				/(Wir haben deinen Widerruf am .+ \(Schweizer Zeit\) erhalten\.)/,
				t
			)
		).toBeTruthy();
		expect(await fromMail(email, /(Das Stundenpaket endete sofort\.)/, t)).toBeTruthy();
	} finally {
		await sql`DELETE FROM event WHERE user_id = ${u.id}`;
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql.end();
	}
});

test('a team invite goes out in the language of the invited account', async ({ page }) => {
	const t = Date.now();
	const owner = `e2e-inv-owner-${t}@example.test`;
	const guest = `e2e-inv-guest-${t}@example.test`;
	await signUp(page, owner, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [me] = await sql`SELECT id FROM "user" WHERE email = ${owner}`;
	const org = `e2e-inv-${t}`;
	try {
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at, locale)
			VALUES (${org + '-g'}, 'E2E Gast', ${guest}, true, now(), now(), 'de')`;
		await sql`INSERT INTO organization (id, name, slug, created_at) VALUES (${org}, 'E2E Sprachteam', ${org}, now())`;
		await sql`INSERT INTO member (id, organization_id, user_id, role, created_at)
			VALUES (${org + '-o'}, ${org}, ${me.id}, 'owner', now())`;
		await sql`INSERT INTO subscription (id, organization_id, stripe_customer_id, plan, status, seats, current_period_end)
			VALUES (${'sub_' + org}, ${org}, 'cus_e2e', 'team', 'active', 5, now() + interval '30 days')`;

		await open(page, '/app/settings/team');
		await page.getByLabel('Email', { exact: true }).fill(guest);
		await page.getByRole('button', { name: 'Send invite' }).click();
		await expect(page.getByText(`Invite sent to ${guest}`)).toBeVisible();
		expect(
			await fromMail(guest, /(hat dich ins Team E2E Sprachteam auf KubeLab eingeladen)/, t)
		).toBeTruthy();

		// The export names the team and lists the invite the owner sent.
		const data = await (await page.request.get('/app/settings/account/export')).json();
		expect(data.organizations).toEqual([
			expect.objectContaining({ name: 'E2E Sprachteam', role: 'owner' })
		]);
		expect(data.teamInvites).toEqual([
			expect.objectContaining({ team: 'E2E Sprachteam', email: guest, sentByYou: true })
		]);
	} finally {
		await sql`DELETE FROM subscription WHERE id = ${'sub_' + org}`;
		await sql`DELETE FROM organization WHERE id = ${org}`;
		await sql`DELETE FROM "user" WHERE id = ${org + '-g'}`;
		await sql.end();
	}
});

test('the only sign-in method says why it cannot be disconnected', async ({ page }) => {
	test.skip(!process.env.GITHUB_CLIENT_ID, 'needs GitHub sign-in configured');
	const t = Date.now();
	const email = `e2e-only-gh-${t}@example.test`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	// GitHub is now the only way in.
	await sql`DELETE FROM account WHERE user_id = ${u.id}`;
	await sql`INSERT INTO account (id, account_id, provider_id, user_id, updated_at)
		VALUES (${'gh-' + t}, ${'gh-' + t}, 'github', ${u.id}, now())`;
	await sql.end();
	await open(page, '/app/settings/account');
	const row = page.getByRole('listitem').filter({ hasText: 'GitHub' });
	await expect(row.getByRole('button', { name: 'Disconnect' })).toBeDisabled();
	await expect(row.getByText('Your only way to sign in')).toBeVisible();
});
