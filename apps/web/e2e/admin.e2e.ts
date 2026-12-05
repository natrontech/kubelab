import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { PASSWORD, emailCode, fromMail, open, signUp, totp } from './helpers.ts';

const ADMIN = 'admin@example.test'; // scripts/seed.ts, password from helpers.ts

// The seeded admin starts without two-factor. This spec turns it on and puts it back.
async function twoFactorOff() {
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`DELETE FROM two_factor WHERE user_id = (SELECT id FROM "user" WHERE email = ${ADMIN})`;
	await sql`UPDATE "user" SET two_factor_enabled = false WHERE email = ${ADMIN}`;
	await sql.end();
}
test.beforeAll(twoFactorOff);
test.afterAll(twoFactorOff);

async function adminWithTwoFactor(page: Page) {
	// Without two-factor an admin proves the mailbox first (ADR 0011).
	await emailCode(page, ADMIN);
	await page.waitForURL('**/app');
	await open(page, '/admin');
	await page.waitForURL('**/app/settings/security?required=admin');
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Turn on two-factor sign-in' }).click();
	await page.getByLabel('Your password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Continue' }).click();
	const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
	await page.getByLabel(/6-digit code/).fill(totp(secret));
	await page.getByRole('button', { name: 'Turn on', exact: true }).click();
	await page.getByRole('button', { name: 'I saved them' }).click();
	await page.waitForURL(/\/admin$/);
}

test('an admin opens the new pages and helps a learner', async ({ page, browser }) => {
	page.on('dialog', (d) => d.accept());
	await adminWithTwoFactor(page);

	await test.step('overview shows billed machine hours', async () => {
		await expect(
			page.getByRole('heading', { name: 'Lab machine hours, last 30 days' })
		).toBeVisible();
	});

	await test.step('organizations link to their members', async () => {
		await open(page, '/admin/orgs');
		await expect(page.getByRole('heading', { name: 'Organizations', level: 1 })).toBeVisible();
		await page.getByRole('link', { name: 'Demo Corp' }).click();
		await expect(page.getByRole('heading', { name: 'Demo Corp', level: 1 })).toBeVisible();
		await page.getByRole('link', { name: 'Katherine Johnson' }).click();
		await expect(
			page.getByRole('heading', { name: 'Katherine Johnson', level: 1 })
		).toBeVisible();
	});

	await test.step('content status lists the courses', async () => {
		await open(page, '/admin/content?range=all');
		await expect(page.getByRole('heading', { name: 'Content', level: 1 })).toBeVisible();
		await expect(
			page
				.getByRole('heading', { name: 'Needs a look' })
				.or(page.getByText('No exercise activity in this range'))
		).toBeVisible();
	});

	await test.step('the seeded new learner is confirmed: nothing to resend', async () => {
		await open(page, '/admin/users?q=new@example.test');
		await page.getByRole('link', { name: 'Alan Turing' }).click();
		await expect(page.getByText('The email is confirmed. Nothing to send.')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Resend confirmation mail' })).toHaveCount(0);
	});

	// A learner who signed up and never clicked the link.
	const email = `e2e-unconfirmed-${Date.now()}@example.test`;
	const learner = await browser.newPage();
	await open(learner, '/signup');
	await learner.getByLabel('Name').fill('E2E Unconfirmed');
	await learner.getByLabel('Work or personal email').fill(email);
	await learner.getByLabel('Password').fill(`${PASSWORD}-${Date.now()}`);
	await learner.getByRole('checkbox').check();
	await learner.getByRole('button', { name: 'Create account', exact: true }).click();
	await learner.waitForURL('**/check-email');
	await learner.close();

	await test.step('resend the confirmation mail', async () => {
		await open(page, `/admin/users?q=${encodeURIComponent(email)}`);
		await page.getByRole('link', { name: 'E2E Unconfirmed' }).click();
		await page.waitForLoadState('networkidle');
		const since = Date.now() - 1_000;
		await page.getByRole('button', { name: 'Resend confirmation mail' }).click();
		await expect(page.getByText(`Confirmation mail sent to ${email}.`)).toBeVisible();
		expect(await fromMail(email, /(https?:\/\/\S+verify-email\S+)/, since)).toContain('token=');
	});

	await test.step('add lab hours', async () => {
		await page.getByLabel('Hours to add').fill('2');
		await page.getByRole('button', { name: 'Add hours' }).click();
		await expect(page.getByText('Added 2 h for this month.')).toBeVisible();
		await expect(page.getByText('Includes 2 h added by support')).toBeVisible();
	});

	await test.step('impersonate and stop', async () => {
		const back = page.url();
		await page.getByRole('button', { name: 'Impersonate' }).click();
		await page.waitForURL('**/app');
		const banner = page.getByRole('complementary', { name: 'Impersonation' });
		await expect(banner).toContainText(email);
		// Looking only: no writes, no auth API besides the session.
		const origin = new URL(page.url()).origin;
		const post = (path: string) =>
			page.request.post(path, { headers: { origin }, data: {} }).then((r) => r.status());
		expect(await post('/api/auth/update-user')).toBe(403);
		expect(await post('/api/env')).toBe(403);
		expect((await page.request.get('/api/auth/list-sessions')).status()).toBe(403);
		expect((await page.request.get('/api/auth/get-session')).status()).toBe(200);
		await banner.getByRole('button', { name: 'Stop impersonating' }).click();
		await page.waitForURL(back);
		await expect(
			page.getByRole('heading', { name: 'E2E Unconfirmed', level: 1 })
		).toBeVisible();
		await expect(page.getByRole('complementary', { name: 'Impersonation' })).toHaveCount(0);
	});

	await test.step('a new admin signs in again', async () => {
		// A session from before could rest on a leaked password (ADR 0011).
		const promoted = `e2e-promoted-${Date.now()}@example.test`;
		const other = await browser.newPage();
		await signUp(other, promoted, `${PASSWORD}-${Date.now()}`);
		await open(page, `/admin/users?q=${encodeURIComponent(promoted)}`);
		await page.getByRole('button', { name: 'Make admin' }).click();
		await expect(page.getByText('Now an admin.')).toBeVisible();
		await other.goto('/app');
		await other.waitForURL('**/login**');
		await other.close();
	});
});
