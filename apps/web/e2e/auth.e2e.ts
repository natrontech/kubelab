import { expect, test, type Locator, type Page } from '@playwright/test';
import postgres from 'postgres';
import {
	MAILPIT,
	emailCode,
	fromMail,
	login,
	open,
	signUp,
	signUpForm,
	captchaSolved,
	verifyLink
} from './helpers.ts';

const unique = (tag: string) => `e2e-${tag}-${Date.now()}@example.test`;

/** A platform authenticator that says yes by itself, as Touch ID would. */
async function authenticator(page: Page) {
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
	return {
		credentials: async () =>
			(await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials,
		remove: () => cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId })
	};
}

test('an email code signs in', async ({ page }) => {
	await emailCode(page, 'new@example.test');
	await page.waitForURL('**/app');
});

test('an admin adds a passkey before /admin opens, then signs in only with it', async ({
	page
}) => {
	test.setTimeout(120_000); // rate-limited code steps
	// A fresh admin: login() gives the seeded one a stand-in passkey.
	const email = unique('admin-pk');
	const id = `e2e-admin-pk-${Date.now()}`;
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at)
		VALUES (${id}, 'E2E Admin', ${email}, true, 'admin', now(), now())`;
	try {
		const device = await authenticator(page);
		// Without a passkey, an admin proves the mailbox first.
		await emailCode(page, email);
		await page.waitForURL('**/app');
		await open(page, '/admin');
		await page.waitForURL('**/app/settings/security?required=admin');
		await expect(page.getByRole('alert')).toContainText('Admins need a passkey.');
		// An older session proved only the mailbox: the passkey ends it.
		await sql`INSERT INTO session (id, token, user_id, expires_at, created_at, updated_at)
			VALUES (${`${id}-old`}, ${`${id}-old`}, ${id}, now() + interval '1 day', now(), now())`;
		await page.getByRole('button', { name: 'Add a passkey' }).click();
		await page.waitForURL(/\/admin$/);
		expect(await sql`SELECT 1 FROM session WHERE user_id = ${id}`).toHaveLength(1);

		// The last passkey stays: without it, the admin would lose /admin.
		await open(page, '/app/settings/security');
		await page.getByRole('button', { name: 'Remove passkey', exact: true }).click();
		await page.getByRole('button', { name: 'Yes, remove passkey' }).click();
		await expect(page.getByRole('alert')).toHaveText(
			'Admins keep at least one passkey. Add another one first.'
		);
		// A stale sign-in warns before the button signs out: only the passkey gets back in.
		await sql`UPDATE session SET created_at = now() - interval '11 minutes' WHERE user_id = ${id}`;
		await page.reload();
		await expect(page.getByText('That sign-in needs a passkey')).toBeVisible();

		// The passkey signs in. Conditional UI may do it from autofill before the button.
		await page.context().clearCookies();
		await open(page, '/login');
		if (!page.url().endsWith('/app'))
			await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
		await page.waitForURL('**/app');
		await open(page, '/admin');
		await expect(page).toHaveURL(/\/admin$/);

		// A code from the mailbox no longer does.
		await device.remove();
		await page.context().clearCookies();
		await emailCode(page, email);
		await expect(page.getByRole('alert')).toContainText('Admins sign in with their passkey');
		await expect(page).toHaveURL(/\/login/);
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});

test('a passkey signs in on its own', async ({ page }) => {
	const device = await authenticator(page);

	const email = unique('passkey');
	await signUp(page, email);
	await open(page, '/app/settings/security');
	await expect(page.getByText('No passkeys yet.')).toBeVisible();
	// A passkey needs a recent sign-in: an old stolen session cannot add one.
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`UPDATE session SET created_at = now() - interval '11 minutes'
		WHERE user_id = (SELECT id FROM "user" WHERE email = ${email})`;
	await sql.end();
	const add = page.getByRole('button', { name: 'Add a passkey', exact: true });
	const again = page.getByRole('button', { name: 'Sign in again to add a passkey' });
	// The page was open while the sign-in aged: the server refuses, and the way forward takes the focus.
	await add.click();
	await expect(again).toBeFocused();
	// Refused before the browser made a credential: no orphan passkey in the manager.
	expect(await device.credentials()).toEqual([]);
	// A reload knows the age: no form that can only fail.
	await page.reload();
	await expect(again).toBeVisible();
	await expect(add).toHaveCount(0);
	// It says what the button does before it signs out, and the old session is gone after it.
	await expect(page.getByText('The button signs you out here')).toBeVisible();
	await expect(page.getByText('That sign-in needs a passkey')).toHaveCount(0);
	const old = (await page.context().cookies()).find((c) => c.name.endsWith('session_token'))!;
	await again.click();
	await page.waitForURL(/\/login\?next=%2Fapp%2Fsettings%2Fsecurity$/);
	const stale = await page.request.get('/api/auth/get-session', {
		headers: { cookie: `${old.name}=${old.value}` }
	});
	expect(await stale.json()).toBeNull();
	// Signing in again comes back to this page, which names the account, and now the passkey is added.
	await emailCode(page, email, page.url());
	await page.waitForURL('**/app/settings/security');
	await expect(page.getByText(`Signed in as ${email}.`)).toBeVisible();
	await page.getByLabel(/Name for the new passkey/).fill('Test key');
	await add.click();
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

test('right after a sign-in, the dashboard offers a passkey until one exists or "Not now"', async ({
	page
}) => {
	const device = await authenticator(page);
	const email = unique('prompt');
	await signUp(page, email);
	const prompt = page.getByRole('region', { name: 'Sign in with a passkey next time' });
	await expect(prompt).toBeVisible();
	await prompt.getByRole('button', { name: 'Not now' }).click();
	await expect(prompt).toBeHidden();
	await open(page, '/app');
	await expect(prompt).toBeHidden();

	// Past the 10 minutes a passkey needs, the offer would only fail.
	await page.evaluate(() => localStorage.removeItem('kl-passkey-prompt'));
	const sql = postgres(process.env.DATABASE_URL!);
	const age = (minutes: number) =>
		sql`UPDATE session SET created_at = now() - make_interval(mins => ${minutes})
			WHERE user_id = (SELECT id FROM "user" WHERE email = ${email})`;
	await age(11);
	await open(page, '/app');
	await expect(prompt).toBeHidden();
	await age(0);
	await sql.end();

	await open(page, '/app');
	await prompt.getByRole('button', { name: 'Add a passkey' }).click();
	await expect(page.getByText('Passkey added. Next time')).toBeVisible();
	await expect(prompt).toBeHidden();
	expect(await device.credentials()).toHaveLength(1);
	await open(page, '/app');
	await expect(prompt).toBeHidden();
});

test('a sign-up confirms with the code from the mail, and a scanner confirms nothing', async ({
	page
}) => {
	const email = unique('signup-code');
	const since = Date.now() - 1_000;
	await signUpForm(page, email);
	// The page asks for the code its field takes, not for a click.
	await expect(page.getByText('Type the 6-digit code from the email.')).toBeVisible();
	const sql = postgres(process.env.DATABASE_URL!);
	const verified = async () =>
		(await sql`SELECT email_verified FROM "user" WHERE email = ${email}`)[0].email_verified;
	try {
		// A mail scanner opening the link confirms nothing: the page needs a button press.
		expect((await page.request.get(await verifyLink(email))).ok()).toBe(true);
		expect(await verified()).toBe(false);
		const code = await fromMail(email, /signed up\. It works for 5 minutes\.\s+(\d{6})/, since);
		await page.getByLabel('Code from the email').fill(code);
		await page.getByRole('button', { name: 'Confirm email' }).click();
		await page.waitForURL('**/app**');
		expect(await verified()).toBe(true);
		const events = await sql`SELECT 1 FROM event e JOIN "user" u ON u.id = e.user_id
			WHERE u.email = ${email} AND e.name = 'email_verified'`;
		expect(events).toHaveLength(1);
	} finally {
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
	const post = (path: string, email: string, ip: string, type = 'sign-in') =>
		page.request.post(`/api/auth${path}`, {
			headers: { origin, 'x-forwarded-for': ip },
			data: { email, callbackURL: '/app', type }
		});

	const nobody = unique('nobody');
	expect((await post('/sign-in/magic-link', nobody, other)).ok()).toBe(true);

	const email = unique('mailcap');
	await signUpForm(page, email); // the confirm mail, from loopback
	// Only sign-in codes are mailed. Other types must not spend the cap without a mail the
	// owner would notice.
	for (const type of ['email-verification', 'forget-password'])
		expect((await post('/email-otp/send-verification-otp', email, home, type)).status()).toBe(
			400
		);
	const answers: number[] = [];
	for (const path of [
		'/sign-in/magic-link',
		'/sign-in/magic-link',
		'/sign-in/magic-link',
		'/email-otp/send-verification-otp',
		'/email-otp/send-verification-otp',
		'/email-otp/send-verification-otp'
	])
		answers.push((await post(path, email, home)).status());
	// Six from one network: five go out. A code past the cap is refused before it exists:
	// each code would allow three guesses.
	expect(answers).toEqual([200, 200, 200, 200, 200, 429]);
	await expect.poll(() => mails(email), { timeout: 10_000 }).toBe(6);
	await page.waitForTimeout(2000);
	expect(await mails(email)).toBe(6);
	expect(await mails(nobody)).toBe(0);

	// The cap counts per network: requests from elsewhere cannot silence the owner's mail.
	expect((await post('/sign-in/magic-link', email, away)).ok()).toBe(true);
	await expect.poll(() => mails(email), { timeout: 10_000 }).toBe(7);
});

test('an address takes at most 10 wrong codes an hour, from any network', async ({ page }) => {
	// A new code resets the 3 tries, so without this an inbox's 30 codes allow 90 guesses.
	const n = 1 + (Date.now() % 250);
	const origin = new URL(process.env.ORIGIN ?? 'http://localhost:5173').origin;
	const email = unique('guess');
	await signUp(page, email);
	const answers: number[] = [];
	for (let i = 1; i <= 11; i++)
		answers.push(
			(
				await page.request.post('/api/auth/sign-in/email-otp', {
					headers: { origin, 'x-forwarded-for': `203.0.113.${(n + i) % 250}` },
					data: { email, otp: '000000' }
				})
			).status()
		);
	expect(answers.slice(0, 10)).not.toContain(429);
	expect(answers[10]).toBe(429);
});

test('an encoded path gets the same sign-in check as the plain one', async ({ page }) => {
	await page.goto('/%61dmin/users');
	await expect(page).toHaveURL(/\/login\?next=/);
});

test('a confirmation link that failed says so and points to a new one', async ({ page }) => {
	const email = unique('deadlink');
	await signUpForm(page, email);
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

test('a suspended account is told so, not asked to confirm', async ({ page }) => {
	const email = unique('suspended');
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`UPDATE "user" SET banned = true WHERE email = ${email}`;
	await sql.end();
	await page.context().clearCookies();
	await emailCode(page, email);
	await expect(page.getByRole('alert')).toContainText('This account is suspended.');
});

test('a sign-in link to an address the server refuses says so', async ({ page }) => {
	await open(page, '/login');
	await page.getByRole('button', { name: 'Use a link instead' }).click();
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
	await signUp(page, email);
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
	await page.getByRole('button', { name: 'Use a link instead' }).click();
	await expect(page.getByLabel('Email')).toBeFocused();
	await page.getByLabel('Email').fill(unique('focus'));
	await page.getByRole('button', { name: 'Use a code instead' }).click();
	await expect(page.locator('#login-submit')).toBeFocused();
	await page.locator('#login-submit').click();
	await expect(page.locator('#otp')).toBeFocused();
	await page.getByRole('button', { name: 'Send a new code' }).click();
	await expect(page.locator('#login-submit')).toBeFocused();

	// The browser accepts an address without a top-level domain; the server does not.
	await page.getByRole('button', { name: 'Use a link instead' }).click();
	await page.getByLabel('Email').fill('anna@gmail');
	await page.locator('#login-submit').click();
	await expect(page.getByRole('alert')).toBeVisible();
	await expect(page.getByLabel('Email')).toHaveAttribute('aria-describedby', 'login-error');
});

test('on sign-in, the divider parts the passkey button from the email form', async ({ page }) => {
	await open(page, '/login');
	const top = async (l: Locator) => (await l.boundingBox())!.y;
	const or = await top(page.getByText('or', { exact: true }));
	const passkey = page.getByRole('button', { name: 'Sign in with a passkey' });
	expect(await top(passkey)).toBeLessThan(or);
	expect(await top(page.getByLabel('Email'))).toBeGreaterThan(or);
});

test('check-email tells someone with an account why no mail comes', async ({ page }) => {
	await open(page, '/check-email');
	const known = page.getByText('Already have an account with this address?');
	await expect(known).toBeVisible();
	await expect(known.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
});

test('sign-in tells an address without an account why no mail comes', async ({ page }) => {
	// Sign-in mails only addresses with an account, and the page must not tell which.
	const nobody = unique('nobody');
	await open(page, '/login');
	await page.getByLabel('Email').fill(nobody);
	await page.locator('#login-submit').click();
	await expect(page.locator('#otp-help')).toContainText(
		`If ${nobody} has an account, we sent it 6 digits.`
	);

	await open(page, '/login');
	await page.getByRole('button', { name: 'Use a link instead' }).click();
	await page.getByLabel('Email').fill(nobody);
	await page.locator('#login-submit').click();
	await expect(page).toHaveURL(/\/check-email\?link=1/);
	const unknown = page.getByText('No account with this address yet?');
	await expect(unknown).toBeVisible();
	await expect(unknown.getByRole('link', { name: 'Create a free account' })).toHaveAttribute(
		'href',
		'/signup'
	);
});

test('on a phone, the passkey name field keeps its width', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await login(page, 'learner@example.test');
	await open(page, '/app/settings/security');
	const { width } = (await page.getByLabel('Name for the new passkey (optional)').boundingBox())!;
	expect(width).toBeGreaterThan(250);
});
