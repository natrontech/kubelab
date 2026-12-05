import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { PASSWORD, signUp } from './helpers.ts';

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
