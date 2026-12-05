import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { signId } from '../src/lib/server/token.ts';
import { captchaSolved, fromMail, open } from './helpers.ts';

test('subscribe in the footer, confirm, unsubscribe', async ({ page }) => {
	const since = Date.now();
	const email = `news-${since}@example.test`;
	await open(page, '/pricing');
	const footer = page.getByRole('contentinfo');
	await footer.getByLabel('Email for the newsletter').fill(email);
	await captchaSolved(page);
	await footer.getByRole('button', { name: 'Subscribe' }).click();
	await expect(footer.getByText('Check your inbox and confirm')).toBeVisible();

	const link = await fromMail(email, /(https?:\/\/\S+\/newsletter\/confirm\?t=\S+)/, since);
	const sql = postgres(process.env.DATABASE_URL!);
	const pending = () =>
		sql`SELECT id, confirmed_at FROM newsletter_subscriber WHERE email = ${email}`;
	// Opening the link confirms nothing: mail scanners open links too.
	await open(page, link);
	expect((await pending())[0].confirmed_at).toBeNull();
	await page.getByRole('button', { name: 'Confirm' }).click();
	await expect(page.getByRole('heading', { name: 'You are subscribed' })).toBeVisible();
	const [row] = await pending();
	expect(row.confirmed_at).not.toBeNull();

	// A link with a changed id does nothing.
	await open(page, link.replace(/t=./, 't=0'));
	await expect(page.getByRole('heading', { name: 'This link does not work' })).toBeVisible();

	const t = signId(process.env.BETTER_AUTH_SECRET!, 'newsletter-unsubscribe', row.id);
	await open(page, `/newsletter/unsubscribe?t=${t}`);
	await page.getByRole('button', { name: 'Unsubscribe' }).click();
	await expect(page.getByRole('heading', { name: 'You are unsubscribed' })).toBeVisible();
	expect(await pending()).toHaveLength(0);
	await sql.end();
});
