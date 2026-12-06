import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { confirmEmail, emailCode, PASSWORD, signUp, signUpForm } from './helpers.ts';

test('an invite gives both accounts lab hours after the first exercise, up to the cap', async ({
	page,
	browser
}) => {
	const t = Date.now();
	const [inviter, invited] = [`inviter-${t}@example.test`, `invited-${t}@example.test`];
	await signUp(page, inviter, `${PASSWORD}-${t}`);
	await page.goto('/app/settings/billing');
	const link = await page.getByLabel('Your invite link').inputValue();
	expect(link).toMatch(/\/r\/[\w-]{8}$/);
	await expect(page.getByText('0 of 10 h received from invites')).toBeVisible();

	const friend = await (await browser.newContext()).newPage();
	await friend.goto('/r/unknown0');
	await expect(friend).toHaveURL(/\/signup$/);
	await expect(friend.getByText('A friend invited you')).toHaveCount(0);
	await friend.goto(link);
	await expect(friend.getByText('A friend invited you.')).toBeVisible();
	await signUp(friend, invited, `${PASSWORD}-${t}`);

	// Nothing before the first exercise.
	await friend.goto('/app/settings/billing');
	await expect(friend.getByText('0 of 10 h received from invites')).toBeVisible();

	const sql = postgres(process.env.DATABASE_URL!);
	try {
		// 9 of the inviter's 10 hours already came from invites: this one fills the last hour.
		await sql`INSERT INTO lab_pack (id, user_id, minutes, bought_at, expires_at)
			SELECT ${`referral:e2e-${t}:inviter`}, id, 540, now(), now() + interval '1 year'
			FROM "user" WHERE email = ${inviter}`;
		// What progress.ts records for the first finished exercise.
		await sql`INSERT INTO badge (user_id, badge)
			SELECT id, 'first-steps' FROM "user" WHERE email = ${invited}`;
	} finally {
		await sql.end();
	}

	await friend.reload();
	await expect(friend.getByText(/2 h from an invite, valid until/)).toBeVisible();
	await expect(friend.getByText('2 of 10 h received from invites')).toBeVisible();

	await page.reload();
	await expect(page.getByText(/^1 h from an invite, valid until/)).toBeVisible();
	await expect(page.getByText('You got the most hours invites give.')).toBeVisible();
	// A second settle adds nothing.
	await friend.reload();
	await expect(friend.getByText('2 of 10 h received from invites')).toBeVisible();
});

test('an alias of an inbox that was already invited brings no second invite', async ({
	page,
	browser
}) => {
	const t = Date.now();
	await signUp(page, `inviter-alias-${t}@example.test`, `${PASSWORD}-${t}`);
	await page.goto('/app/settings/billing');
	const link = await page.getByLabel('Your invite link').inputValue();
	// me+1@ and me+2@ land in the same mailbox (limit.ts inbox()).
	const aliases = [`friend-${t}+1@example.test`, `friend-${t}+2@example.test`];
	for (const email of aliases) {
		const friend = await (await browser.newContext()).newPage();
		await friend.goto(link);
		await signUp(friend, email, `${PASSWORD}-${t}`);
		await friend.context().close();
	}
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		const rows = await sql`SELECT u.email, r.referred_by IS NOT NULL AS invited
			FROM "user" u LEFT JOIN referral r ON r.user_id = u.id WHERE u.email IN ${sql(aliases)}`;
		const invited = Object.fromEntries(rows.map((r) => [r.email, r.invited]));
		expect([invited[aliases[0]], invited[aliases[1]] ?? false]).toEqual([true, false]);
	} finally {
		await sql.end();
	}
});

test("a stranger's sign-up with someone else's address binds no invite", async ({
	page,
	browser
}) => {
	const t = Date.now();
	await signUp(page, `inviter-stranger-${t}@example.test`, `${PASSWORD}-${t}`);
	await page.goto('/app/settings/billing');
	const link = await page.getByLabel('Your invite link').inputValue();
	const owner = `owner-${t}@example.test`;
	const stranger = await (await browser.newContext()).newPage();
	await stranger.goto(link);
	await signUpForm(stranger, owner, `${PASSWORD}-${t}`);
	// The owner confirms in their own browser, which holds no invite.
	const own = await (await browser.newContext()).newPage();
	await confirmEmail(own, owner);
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		const verified = async () =>
			(await sql`SELECT email_verified FROM "user" WHERE email = ${owner}`)[0]
				?.email_verified;
		await expect.poll(verified).toBe(true);
		const invited = await sql`SELECT 1 FROM referral r JOIN "user" u ON u.id = r.user_id
			WHERE u.email = ${owner} AND r.referred_by IS NOT NULL`;
		expect(invited).toHaveLength(0);
	} finally {
		await sql.end();
	}
});

test('an invited learner who signs in with a code instead of the confirm link keeps the invite', async ({
	page,
	browser
}) => {
	const t = Date.now();
	await signUp(page, `inviter-code-${t}@example.test`, `${PASSWORD}-${t}`);
	await page.goto('/app/settings/billing');
	const link = await page.getByLabel('Your invite link').inputValue();
	const invited = `invited-code-${t}@example.test`;
	const friend = await (await browser.newContext()).newPage();
	await friend.goto(link);
	await signUpForm(friend, invited, `${PASSWORD}-${t}`);
	// The code proves the inbox, like the confirm link.
	await emailCode(friend, invited);
	await friend.waitForURL('**/app**');
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		const rows = await sql`SELECT 1 FROM referral r JOIN "user" u ON u.id = r.user_id
			WHERE u.email = ${invited} AND u.email_verified AND r.referred_by IS NOT NULL`;
		expect(rows).toHaveLength(1);
	} finally {
		await sql.end();
	}
});
