import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import { PASSWORD, emailCode, fromMail, login, open, signUp, totp } from './helpers.ts';

const unique = (tag: string) => `e2e-${tag}-${Date.now()}@example.test`;
const window = () => Math.floor(Date.now() / 30_000);

test('an email code signs in', async ({ page }) => {
	await emailCode(page, 'new@example.test');
	await page.waitForURL('**/app');
});

test('an admin without two-factor cannot sign in with the password alone', async ({ page }) => {
	// A fresh admin: admin.e2e.ts turns two-factor on for the seeded one while it runs.
	const email = unique('admin-pw');
	const password = `${PASSWORD}-${Date.now()}`;
	await signUp(page, email, password);
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`UPDATE "user" SET role = 'admin' WHERE email = ${email}`;
	await sql.end();
	await page.context().clearCookies();

	await open(page, '/login');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(password);
	// Sign-in allows 3 tries per 10 s; parallel specs share that budget.
	await expect(async () => {
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await expect(page.getByRole('alert')).toContainText('email code or link first', {
			timeout: 2_000
		});
	}).toPass({ intervals: [5_000], timeout: 40_000 });
	await emailCode(page, email);
	await page.waitForURL('**/app');
});

test('an admin turns on two-factor, then needs a code to sign in', async ({ page }) => {
	const email = unique('admin');
	const password = `${PASSWORD}-${Date.now()}`;
	await signUp(page, email, password);
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`UPDATE "user" SET role = 'admin' WHERE email = ${email}`;
	await sql.end();

	// A second browser holds an older one-factor session.
	const other = await page
		.context()
		.browser()!
		.newContext({ baseURL: test.info().project.use.baseURL });
	const older = await other.newPage();
	await emailCode(older, email);
	await older.waitForURL('**/app');

	await page.goto('/admin');
	await page.waitForURL('**/app/settings/security?required=admin');
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Turn on two-factor sign-in' }).click();
	await page.getByLabel('Your password').fill(password);
	await page.getByRole('button', { name: 'Continue' }).click();
	const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
	const used = window();
	await page.getByLabel(/6-digit code/).fill(totp(secret));
	await page.getByRole('button', { name: 'Turn on', exact: true }).click();
	const backup = (await page.getByTestId('backup-codes').locator('li').first().textContent())!;
	await page.getByRole('button', { name: 'I saved them' }).click();
	await page.waitForURL(/\/admin$/);
	// Turning it on ended the older session.
	await older.goto('/app');
	await older.waitForURL('**/login**');
	await other.close();

	// Password sign-in now asks for the code. Wait for a fresh code window.
	await page.context().clearCookies();
	while (window() === used) await page.waitForTimeout(1_000);
	await login(page, email, password, '**/two-factor**');
	await page.getByLabel('Authentication code').fill(totp(secret));
	// Admins get no trusted browser: the box does nothing for them.
	await page.getByLabel('Trust this browser for 30 days').check();
	await page.getByRole('button', { name: 'Continue' }).click();
	await page.waitForURL('**/app');
	expect((await page.context().cookies()).some((c) => c.name.endsWith('trust_device'))).toBe(
		false
	);
	await page.goto('/admin');
	await expect(page).toHaveURL(/\/admin$/);
	await page.waitForLoadState('networkidle');

	// A backup code works once in place of the app.
	await page.context().clearCookies();
	await login(page, email, password, '**/two-factor**');
	await page.getByRole('button', { name: 'Use a backup code' }).click();
	await page.getByLabel('Backup code').fill(backup);
	await page.getByRole('button', { name: 'Continue' }).click();
	await page.waitForURL('**/app');

	// Admins keep two-factor on: no button, and the API refuses.
	await open(page, '/app/settings/security');
	await expect(page.getByText('Admins keep two-factor sign-in on.')).toBeVisible();
	const status = await page.evaluate(
		async ([password, code]) =>
			(
				await fetch('/api/auth/two-factor/disable', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ password, code })
				})
			).status,
		[password, totp(secret)]
	);
	expect(status).toBe(403);

	// One-factor email sign-in no longer works for this account.
	await page.context().clearCookies();
	await emailCode(page, email);
	await expect(page.getByRole('alert')).toContainText('uses two-factor sign-in');
});

test('turning two-factor off needs a current code', async ({ page }) => {
	const password = `${PASSWORD}-${Date.now()}`;
	await signUp(page, unique('tf-off'), password);
	await open(page, '/app/settings/security');
	await page.getByRole('button', { name: 'Turn on two-factor sign-in' }).click();
	await page.getByLabel('Your password').fill(password);
	await page.getByRole('button', { name: 'Continue' }).click();
	const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
	await page.getByLabel(/6-digit code/).fill(totp(secret));
	await page.getByRole('button', { name: 'Turn on', exact: true }).click();
	await page.getByRole('button', { name: 'I saved them' }).click();

	await page.getByRole('button', { name: 'Turn off two-factor sign-in' }).click();
	await page.getByLabel('Your password').fill(password);
	const code = page.getByLabel('Code from your authenticator app');
	const off = page.getByRole('button', { name: 'Turn off', exact: true });
	// /two-factor/* allows 3 calls per 10 s, so retry on the limit.
	await code.fill('not-a-code');
	await expect(async () => {
		await off.click();
		await expect(page.getByRole('alert')).toContainText('code is wrong', { timeout: 2_000 });
	}).toPass({ intervals: [5_000], timeout: 30_000 });
	await code.fill(totp(secret));
	await expect(async () => {
		await off.click();
		await expect(page.getByRole('status')).toContainText('is off', { timeout: 2_000 });
	}).toPass({ intervals: [5_000], timeout: 30_000 });
});

test('a passkey signs in on its own', async ({ page }) => {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});

	await signUp(page, unique('passkey'), `${PASSWORD}-${Date.now()}`);
	await open(page, '/app/settings/security');
	await expect(page.getByText('No passkeys yet.')).toBeVisible();
	await page.getByLabel(/Name for the new passkey/).fill('Test key');
	await page.getByRole('button', { name: 'Add a passkey' }).click();
	await expect(page.getByText('Passkey added')).toBeVisible();
	await expect(page.getByText('Test key')).toBeVisible();

	await page.getByRole('button', { name: 'Rename' }).click();
	await page.getByLabel('Passkey name').fill('Work laptop');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Work laptop')).toBeVisible();

	await page.context().clearCookies();
	await open(page, '/login');
	// Conditional UI may sign in from autofill before the button is needed.
	if (!page.url().endsWith('/app'))
		await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
	await page.waitForURL('**/app');

	await open(page, '/app/settings/security');
	await page.getByRole('button', { name: 'Remove', exact: true }).click();
	await page.getByRole('button', { name: 'Remove Work laptop' }).click();
	await expect(page.getByText('No passkeys yet.')).toBeVisible();
});
