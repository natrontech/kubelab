import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	MAILPIT,
	PASSWORD,
	emailCode,
	enableTwoFactor,
	passTwoFactor,
	fromMail,
	login,
	open,
	signUp,
	signUpForm,
	totp,
	confirmEmail,
	captchaSolved,
	verifyLink
} from './helpers.ts';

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
	await page.getByLabel('Password', { exact: true }).fill(password);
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
	const { secret, backup } = await enableTwoFactor(page, password);
	const used = window();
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
	await passTwoFactor(page);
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
	await passTwoFactor(page);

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
	// The admin API is closed over HTTP: /admin form actions call it in-process.
	const post = (url: string, body: object) =>
		page.evaluate(
			async ([url, body]) =>
				(
					await fetch(url as string, {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify(body)
					})
				).status,
			[url, body] as const
		);
	expect(
		await post('/api/auth/admin/update-user', {
			userId: 'x',
			data: { twoFactorEnabled: false }
		})
	).toBe(404);
	expect(await post('/api/auth/admin/update-user/', { userId: 'x', data: {} })).toBe(404);
	// remove-user skips the lab stop and the Stripe cancel of account deletion.
	expect(await post('/api/auth/admin/remove-user', { userId: 'x' })).toBe(404);
	expect(await post('/api/auth/admin/set-role', { userId: 'x', role: 'user,admin' })).toBe(404);
	// It would sign this admin in as the learner with write access, outside impersonation.
	expect(await post('/api/auth/admin/set-user-password', { userId: 'x', newPassword: 'x' })).toBe(
		404
	);

	// One-factor email sign-in no longer works for this account.
	await page.context().clearCookies();
	await emailCode(page, email);
	await expect(page.getByRole('alert')).toContainText('uses two-factor sign-in');
});

test('turning two-factor off needs a current code, with a per-user limit', async ({ page }) => {
	const email = unique('tf-off');
	const password = `${PASSWORD}-${Date.now()}`;
	await signUp(page, email, password);
	await open(page, '/app/settings/security');
	const { secret } = await enableTwoFactor(page, password);
	const sql = postgres(process.env.DATABASE_URL!);
	const [{ id }] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const fails = async () =>
		Number(
			(
				await sql`SELECT count(*) AS n FROM verification WHERE identifier = ${'code-fail-' + id}`
			)[0].n
		);

	// With two-factor on, a session cannot call the verify endpoints directly.
	// Enabling just used the /two-factor/* limit (3 calls per 10 s), so retry on it.
	await expect(async () => {
		const direct = await page.evaluate(
			async (code) =>
				(
					await fetch('/api/auth/two-factor/verify-totp', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ code })
					})
				).text(),
			totp(secret)
		);
		expect(direct).toContain('ALREADY_SIGNED_IN');
	}).toPass({ intervals: [5_000], timeout: 30_000 });

	await page.getByRole('button', { name: 'Turn off two-factor sign-in' }).click();
	await page.getByLabel('Your password').fill(password);
	const code = page.getByLabel('Code from your authenticator app');
	const off = page.getByRole('button', { name: 'Turn off', exact: true });
	// /two-factor/* allows 3 calls per 10 s, so retry on the limit.
	const expectAlert = (text: string) =>
		expect(async () => {
			await off.click();
			await expect(page.getByRole('alert')).toContainText(text, { timeout: 2_000 });
		}).toPass({ intervals: [5_000], timeout: 30_000 });
	// An expired row from an earlier lock is cleaned up on the next check.
	await sql`INSERT INTO verification (id, identifier, value, expires_at)
		VALUES (${crypto.randomUUID()}, ${'code-fail-' + id}, ${id}, ${new Date(Date.now() - 1_000)})`;
	await code.fill('not-a-code');
	await expectAlert('code is wrong');
	expect(await fails()).toBe(1);

	// Ten wrong codes in 15 minutes lock the check, also for a valid code.
	const later = new Date(Date.now() + 15 * 60_000);
	for (let i = 0; i < 9; i++)
		await sql`INSERT INTO verification (id, identifier, value, expires_at)
			VALUES (${crypto.randomUUID()}, ${'code-fail-' + id}, ${id}, ${later})`;
	await code.fill(totp(secret));
	await expectAlert('Too many wrong codes');
	expect(await fails()).toBe(10); // a refused attempt does not count

	await sql`DELETE FROM verification WHERE identifier = ${'code-fail-' + id}`;
	await expect(async () => {
		await off.click();
		await expect(page.getByRole('status')).toContainText('is off', { timeout: 2_000 });
	}).toPass({ intervals: [5_000], timeout: 30_000 });
	await sql.end();
});

test('with two-factor on, a passkey needs a code and trust ends with promotion', async ({
	page
}) => {
	test.setTimeout(180_000); // several rate-limited steps
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});
	const email = unique('tf-trust');
	const password = `${PASSWORD}-${Date.now()}`;
	await signUp(page, email, password);
	await open(page, '/app/settings/security');
	const { secret } = await enableTwoFactor(page, password);

	// Adding a passkey asks for a code.
	const code = page.getByLabel('Authenticator code');
	const add = page.getByRole('button', { name: 'Add a passkey' });
	await code.fill('000000');
	await expect(async () => {
		await add.click();
		await expect(page.getByRole('alert')).toContainText('code is wrong', { timeout: 3_000 });
	}).toPass({ intervals: [5_000], timeout: 30_000 });
	// Refused before the browser prompt: no passkey on the device that the server never stored.
	expect((await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials).toEqual(
		[]
	);
	// The registration itself still wants a checked code: calling it directly is refused.
	const options = () =>
		page.evaluate(async () => {
			const r = await fetch('/api/auth/passkey/generate-register-options');
			return [r.status, (await r.json()).code];
		});
	expect(await options()).toEqual([400, 'CODE_REQUIRED']);
	await code.fill(totp(secret));
	await expect(async () => {
		await add.click();
		await expect(page.getByText('Passkey added', { exact: true })).toBeVisible({
			timeout: 3_000
		});
	}).toPass({ intervals: [5_000], timeout: 30_000 });
	// The code let this browser ask for options once: a second ask needs a new code.
	expect(await options()).toEqual([400, 'CODE_REQUIRED']);

	// Without the authenticator, passkey autofill on /login cannot sign in by itself.
	await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });

	// A trusted browser skips the code, until the account becomes an admin.
	// A real sign-out: it ends the session on the server and keeps the trust cookie.
	const signOut = async () => {
		await page.waitForLoadState('networkidle');
		await page.evaluate(() =>
			fetch('/api/auth/sign-out', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{}'
			})
		);
	};
	await signOut();
	await login(page, email, password, '**/two-factor**');
	await page.getByLabel('Authentication code').fill(totp(secret));
	await page.getByLabel('Trust this browser for 30 days').check();
	await passTwoFactor(page);
	await signOut();
	await login(page, email, password);
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`UPDATE "user" SET role = 'admin' WHERE email = ${email}`;
	await sql.end();
	await signOut();
	await login(page, email, password, '**/two-factor**');
});

test('a passkey signs in on its own', async ({ page }) => {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('WebAuthn.enable');
	const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
		options: {
			protocol: 'ctap2',
			transport: 'internal',
			hasResidentKey: true,
			hasUserVerification: true,
			isUserVerified: true,
			automaticPresenceSimulation: true
		}
	});

	const email = unique('passkey');
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	await open(page, '/app/settings/security');
	await expect(page.getByText('No passkeys yet.')).toBeVisible();
	await page.getByLabel(/Name for the new passkey/).fill('Test key');
	// Without two-factor, a passkey needs a recent sign-in: an old stolen session cannot add one.
	const sql = postgres(process.env.DATABASE_URL!);
	const age = (
		minutes: number
	) => sql`UPDATE session SET created_at = now() - make_interval(mins => ${minutes})
		WHERE user_id = (SELECT id FROM "user" WHERE email = ${email})`;
	await age(11);
	await page.getByRole('button', { name: 'Add a passkey' }).click();
	await expect(page.getByRole('alert')).toHaveText(
		'Sign in again first. We ask for a recent sign-in before this change.'
	);
	// Refused before the browser made a credential: no orphan passkey in the manager.
	expect((await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials).toEqual(
		[]
	);
	await age(0);
	await sql.end();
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
	await page.getByRole('button', { name: 'Remove Work laptop', exact: true }).click();
	await page.getByRole('button', { name: 'Yes, remove Work laptop' }).click();
	await expect(page.getByText('No passkeys yet.')).toBeVisible();
});

test('a sign-up password joins only from the browser that confirms the address', async ({
	page,
	browser
}) => {
	const t = Date.now();
	const email = `e2e-squat-${t}@example.test`;
	const sql = postgres(process.env.DATABASE_URL!);
	const passwords = () => sql`SELECT 1 FROM account a JOIN "user" u ON u.id = a.user_id
		WHERE u.email = ${email} AND a.provider_id = 'credential'`;
	const squatter = await browser.newContext({ baseURL: test.info().project.use.baseURL });
	try {
		// Someone else signs up with the owner's address. No password exists yet.
		await signUpForm(await squatter.newPage(), email, `squatter-${t}`);
		expect(await passwords()).toHaveLength(0);
		// A mail scanner opening the link confirms nothing: the page needs a button press.
		const link = await verifyLink(email);
		expect((await squatter.request.get(link)).ok()).toBe(true);
		const [u] = await sql`SELECT email_verified FROM "user" WHERE email = ${email}`;
		expect(u.email_verified).toBe(false);
		// The owner opens the link in their own browser: signed in, without that password.
		await confirmEmail(page, email);
		await page.waitForURL('**/app**');
		expect(await passwords()).toHaveLength(0);
		// A session alone cannot add a password: the link to choose one goes to the mailbox.
		await open(page, '/app/settings/account');
		const since = Date.now();
		await page.getByRole('button', { name: 'Email me a link' }).click();
		await expect(page.getByText(`We sent a link to ${email}.`)).toBeVisible();
		// open waits for hydration: a click before it would post the form natively.
		await open(page, await fromMail(email, /(https?:\/\/\S+reset-password\S+)/, since));
		await page.getByLabel('New password').fill(`${PASSWORD}-${t}`);
		await page.getByRole('button', { name: 'Save password' }).click();
		await page.waitForURL('**/login?reset=1');
		expect(await passwords()).toHaveLength(1);
		await login(page, email, `${PASSWORD}-${t}`, '**/app**');
	} finally {
		await squatter.close();
		await sql`DELETE FROM "user" WHERE email = ${email}`;
		await sql.end();
	}
});

const mails = async (to: string) =>
	(
		await (
			await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)
		).json()
	).messages?.length ?? 0;

test('auth mail: no sign-in link to unknown addresses, at most 5 an hour per inbox and network', async ({
	page
}) => {
	// Own documentation addresses (the app trusts X-Forwarded-For from loopback), so these
	// requests use up neither the per-IP limits nor the mail cap of parallel tests.
	const n = 1 + (Date.now() % 250);
	const [home, away, other] = [`198.51.100.${n}`, `203.0.113.${n}`, `192.0.2.${n}`];
	const origin = new URL(process.env.ORIGIN ?? 'http://localhost:5173').origin;
	const post = (path: string, email: string, ip: string) =>
		page.request.post(`/api/auth${path}`, {
			headers: { origin, 'x-forwarded-for': ip },
			data: { email, callbackURL: '/app' }
		});

	const nobody = unique('nobody');
	expect((await post('/sign-in/magic-link', nobody, other)).ok()).toBe(true);

	const email = unique('mailcap');
	await signUpForm(page, email, 'e2e-password-123'); // the confirm mail, from loopback
	for (const path of [
		'/sign-in/magic-link',
		'/sign-in/magic-link',
		'/sign-in/magic-link',
		'/request-password-reset',
		'/request-password-reset',
		'/request-password-reset'
	])
		expect((await post(path, email, home)).ok()).toBe(true);
	// Six from one network: five go out.
	await expect.poll(() => mails(email), { timeout: 10_000 }).toBe(6);
	await page.waitForTimeout(2000);
	expect(await mails(email)).toBe(6);
	expect(await mails(nobody)).toBe(0);

	// The cap counts per network: requests from elsewhere cannot silence the owner's mail.
	expect((await post('/sign-in/magic-link', email, away)).ok()).toBe(true);
	await expect.poll(() => mails(email), { timeout: 10_000 }).toBe(7);
});

test('an encoded path gets the same sign-in check as the plain one', async ({ page }) => {
	await page.goto('/%61dmin/users');
	await expect(page).toHaveURL(/\/login\?next=/);
});

test('a confirmation link that failed says so and points to a new one', async ({ page }) => {
	const email = unique('deadlink');
	await signUpForm(page, email, `${PASSWORD}-${Date.now()}`);
	// A broken signature takes the same path as an expired token (TOKEN_EXPIRED).
	const link = new URL(await verifyLink(email));
	link.searchParams.set('token', link.searchParams.get('token')!.slice(0, -4) + 'AAAA');
	await page.goto(link.href);
	await page.getByRole('button', { name: 'Confirm email' }).click();
	await page.waitForURL('**/confirm-email?error=INVALID_TOKEN');
	await expect(page.getByRole('alert')).toContainText(
		'This link has expired or was already used.'
	);
	await page
		.getByRole('link', { name: 'Sign up again with the same address for a new one.' })
		.click();
	await page.waitForURL('**/signup');
});

test('a password reset before confirming is the password that stays', async ({ page }) => {
	const t = Date.now();
	const email = unique('resetfirst');
	await open(page, '/reset-password?error=INVALID_TOKEN');
	await expect(page.getByRole('alert')).toContainText(
		'This link has expired or was already used.'
	);
	await signUpForm(page, email, `${PASSWORD}-old-${t}`);
	const since = Date.now();
	await open(page, '/forgot-password');
	await page.getByLabel('Email').fill(email);
	await page.getByRole('button', { name: 'Send reset link' }).click();
	// The form goes away: the answer takes the focus, so a screen reader reads it.
	await expect(page.getByText(/the link is on its way/)).toBeFocused();
	await open(page, await fromMail(email, /(https?:\/\/\S+reset-password\S+)/, since));
	await page.getByLabel('New password').fill(`${PASSWORD}-new-${t}`);
	await page.getByRole('button', { name: 'Save password' }).click();
	await page.waitForURL('**/login?reset=1');
	await expect(page.getByText('Password saved. Sign in with your new password.')).toBeVisible();
	// This browser still holds the sign-up password: confirming must not bring it back.
	await confirmEmail(page, email);
	await page.waitForURL('**/app**');
	await page.context().clearCookies();
	await login(page, email, `${PASSWORD}-new-${t}`, '**/app**');
});

test('a suspended account is told so, not asked to confirm', async ({ page }) => {
	const email = unique('suspended');
	const password = `${PASSWORD}-${Date.now()}`;
	await signUp(page, email, password);
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`UPDATE "user" SET banned = true WHERE email = ${email}`;
	await sql.end();
	await page.context().clearCookies();
	await open(page, '/login');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('This account is suspended.');
	await expect(page.getByRole('button', { name: 'Send it again' })).toHaveCount(0);
});

test('a sign-in link to an address the server refuses says so', async ({ page }) => {
	await open(page, '/login');
	await page.getByRole('button', { name: 'Email me a link' }).click();
	// The browser accepts an address without a top-level domain; the server does not.
	await page.getByLabel('Email').fill('anna@gmail');
	await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
	await expect(page.getByRole('alert')).toContainText('We could not send the link.');
	await expect(page).toHaveURL(/\/login/);
});

test('a resent confirmation keeps where the sign-up was going', async ({ page }) => {
	// The login page hands its destination to sign-up.
	await open(page, '/login?next=%2Fjoin%2FDEMO-2026');
	await expect(page.getByRole('link', { name: 'Create a free account' })).toHaveAttribute(
		'href',
		'/signup?next=%2Fjoin%2FDEMO-2026'
	);

	const email = unique('resend-plan');
	await open(page, '/signup?plan=pass');
	await page.getByLabel('Name').fill('E2E Learner');
	await page.getByLabel('Work or personal email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(`${PASSWORD}-${Date.now()}`);
	await page.getByRole('checkbox', { name: /I accept the terms/ }).check();
	await captchaSolved(page);
	await page.getByRole('button', { name: 'Create account', exact: true }).click();
	await page.waitForURL(/\/check-email\?next=%2Fapp%2Fcheckout%3Fplan%3Dpass$/);
	await verifyLink(email);

	const since = Date.now();
	await page.getByRole('button', { name: 'Send it again' }).click();
	// The button turns disabled, so it loses focus: a live region reads the new label.
	await expect(
		page.locator('[aria-live]').getByRole('button', { name: 'Sent again' })
	).toBeVisible();
	const link = await fromMail(email, /(https?:\/\/\S+confirm-email\S+)/, since);
	expect(new URL(link).searchParams.get('callbackURL')).toBe(
		'/app/checkout?plan=pass&welcome=email'
	);
});

test('a sign-in link survives a mail scanner and works once, on the button', async ({
	page,
	browser,
	request
}) => {
	const email = unique('link-scan');
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	const since = Date.now();
	const origin = new URL(process.env.ORIGIN ?? 'http://localhost:5173').origin;
	const sent = await request.post('/api/auth/sign-in/magic-link', {
		headers: { origin },
		data: { email, callbackURL: '/app', errorCallbackURL: '/login' }
	});
	expect(sent.ok()).toBe(true);
	const link = await fromMail(email, /(https?:\/\/\S+\/sign-in-link\?\S+)/, since);
	// A scanner opens the page: the token stays unused.
	expect((await request.get(link)).ok()).toBe(true);
	// Better Auth's own URL, opened from another site or a mail client, leads to the page too.
	const api = link.replace('/sign-in-link?', '/api/auth/magic-link/verify?');
	for (const site of ['cross-site', 'none']) {
		const r = await request.get(api, { headers: { 'sec-fetch-site': site }, maxRedirects: 0 });
		expect(r.status()).toBe(303);
		expect(r.headers().location).toBe(`/sign-in-link${new URL(link).search}`);
	}
	const confirm = await request.get('/api/auth/verify-email?token=x&callbackURL=%2Fapp', {
		headers: { 'sec-fetch-site': 'cross-site' },
		maxRedirects: 0
	});
	expect(confirm.headers().location).toBe('/confirm-email?token=x&callbackURL=%2Fapp');

	const ctx = await browser.newContext();
	const owner = await ctx.newPage();
	await owner.goto(link);
	await owner.getByRole('button', { name: 'Sign in' }).click();
	await owner.waitForURL('**/app');
	// The same link in another browser says why it fails.
	const other = await (await browser.newContext()).newPage();
	await other.goto(link);
	await other.getByRole('button', { name: 'Sign in' }).click();
	await other.waitForURL('**/login?error=INVALID_TOKEN');
	await expect(other.getByRole('alert')).toContainText(
		'This link has expired or was already used.'
	);
	await other.context().close();
	await ctx.close();
});

test('keyboard focus follows the login steps, and fields point at the error', async ({ page }) => {
	await open(page, '/login');
	// A mode button leaves the page when pressed: focus goes to the next step, not to <body>.
	await page.getByRole('button', { name: 'Email me a code' }).click();
	await expect(page.getByLabel('Email')).toBeFocused();
	await page.getByLabel('Email').fill(unique('focus'));
	await page.getByRole('button', { name: 'Use my password' }).click();
	await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
	await page.getByRole('button', { name: 'Email me a code' }).click();
	await expect(page.locator('#login-submit')).toBeFocused();
	await page.locator('#login-submit').click();
	await expect(page.locator('#otp')).toBeFocused();
	await page.getByRole('button', { name: 'Send a new code' }).click();
	await expect(page.locator('#login-submit')).toBeFocused();

	await page.getByRole('button', { name: 'Use my password' }).click();
	await page.getByLabel('Password', { exact: true }).fill('wrong-password-123');
	await page.locator('#login-submit').click();
	await expect(page.getByRole('alert')).toBeVisible();
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
		'aria-describedby',
		'login-error'
	);
});

test('check-email tells someone with an account why no mail comes', async ({ page }) => {
	await open(page, '/check-email');
	await expect(page.getByText('Already have an account with this address?')).toBeVisible();
	await expect(page.getByRole('link', { name: 'reset your password' })).toHaveAttribute(
		'href',
		'/forgot-password'
	);
});

test('a password field shows what was typed and hides it again on submit', async ({ page }) => {
	await open(page, '/login');
	await page.getByLabel('Email').fill(unique('show'));
	const pw = page.getByLabel('Password', { exact: true });
	const show = page.getByRole('button', { name: 'Show password' });
	await pw.fill('wrong-password-123');
	await expect(pw).toHaveAttribute('type', 'password');
	await show.click();
	await expect(pw).toHaveAttribute('type', 'text');
	await expect(show).toHaveAttribute('aria-pressed', 'true');
	await expect(pw).toHaveValue('wrong-password-123');
	// Hidden on submit: browsers offer to save only a password field.
	await page.locator('#login-submit').click();
	await expect(pw).toHaveAttribute('type', 'password');
	await expect(show).toHaveAttribute('aria-pressed', 'false');
});
