import AxeBuilder from '@axe-core/playwright';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import postgres from 'postgres';

export const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:58025';
const sql = postgres(
	process.env.DATABASE_URL ?? 'postgres://kubelab:kubelab@127.0.0.1:55433/kubelab',
	{ onnotice: () => {}, max: 2 }
);
const SECRET = process.env.BETTER_AUTH_SECRET ?? 'dev-only-secret-not-for-production-0000';

/**
 * The narrowed-Free switch (opens() in src/lib/plans.ts): a Week Pass price and FREE_NARROW_FROM.
 * CI has neither. Tests of the old Free and its Pro-only walls skip once the Week Pass is for
 * sale; free-narrow.e2e.ts and week-pass.e2e.ts test the new ones.
 */
export const weekForSale = Boolean(JSON.parse(process.env.PRICING || '{}').week?.once);
export const narrowFree = Boolean(process.env.FREE_NARROW_FROM && weekForSale);
const OLD_FREE = 'the old Free walls: free-narrow.e2e.ts and week-pass.e2e.ts cover the new ones';
export const skipIfNarrow = () => test.skip(weekForSale, OLD_FREE);

/** Dev pages hydrate late; a click before that submits the form natively. */
export async function open(page: Page, path: string) {
	await page.goto(path);
	await page.waitForLoadState('networkidle');
}

/**
 * Signs in as `email` without the sign-in pages, then opens `landing`: a session row and the
 * cookie Better Auth would set, signed the same way (better-call's signCookieValue). The sign-in
 * pages have rate limits the suite would hit; auth.e2e.ts tests them for real. An admin also
 * gets a stand-in passkey, which /admin needs (ADR 0011).
 */
export async function login(
	page: Page,
	email: string,
	landing = '/app',
	impersonatedBy: string | null = null
) {
	const [u] = await sql<{ id: string; role: string | null }[]>`
		SELECT id, role FROM "user" WHERE email = ${email.toLowerCase()}`;
	if (!u) throw new Error(`no account ${email}`);
	if (u.role === 'admin') await adminPasskey(u.id);
	const token = randomBytes(24).toString('base64url');
	await sql`INSERT INTO session (id, token, user_id, impersonated_by, expires_at, created_at, updated_at, user_agent)
		VALUES (${randomUUID()}, ${token}, ${u.id}, ${impersonatedBy}, now() + interval '1 day', now(), now(), 'e2e')`;
	const signature = createHmac('sha256', SECRET).update(token).digest('base64');
	const { baseURL } = test.info().project.use;
	await page.context().addCookies([
		{
			name: 'better-auth.session_token',
			value: encodeURIComponent(`${token}.${signature}`),
			url: baseURL!
		}
	]);
	await open(page, landing);
}

/**
 * A passkey row that no device holds: it lets an admin through, it cannot sign in. Two
 * workers can log in the same admin at once, and NOT EXISTS alone lets both insert.
 */
export async function adminPasskey(userId: string) {
	await sql`INSERT INTO passkey (id, name, public_key, user_id, credential_id, counter, device_type, backed_up, created_at)
		SELECT ${randomUUID()}, 'e2e', 'e2e', ${userId}, ${`e2e-${userId}`}, 0, 'singleDevice', false, now()
		WHERE NOT EXISTS (SELECT 1 FROM passkey WHERE user_id = ${userId})
		ON CONFLICT DO NOTHING`;
}

/**
 * The first match of `re` in the newest matching mail to `to` sent after `since`,
 * polled from Mailpit. Other mail to the same address (specs run in parallel) is skipped.
 */
export async function fromMail(to: string, re: RegExp, since = 0) {
	for (let i = 0; i < 30; i++) {
		const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
		const { messages } = await r.json();
		const fresh = messages?.filter((m: { Created: string }) => Date.parse(m.Created) >= since);
		for (const f of fresh ?? []) {
			const m = await (await fetch(`${MAILPIT}/api/v1/message/${f.ID}`)).json();
			const hit = re.exec(m.Text)?.[1];
			if (hit) return hit;
		}
		await new Promise((r) => setTimeout(r, 500));
	}
	throw new Error(`no matching mail for ${to}`);
}

export const verifyLink = (to: string) => fromMail(to, /(https?:\/\/\S+confirm-email\S+)/);

/** Opens the confirmation link and presses its button, as the owner does. */
export async function confirmEmail(page: Page, to: string) {
	await page.goto(await verifyLink(to));
	await page.getByRole('button', { name: 'Confirm email' }).click();
}

/** With ALTCHA_HMAC_KEY set, a form submits only after the widget solved its challenge. */
export async function captchaSolved(page: Page) {
	if (await page.locator('altcha-widget').count())
		await page.getByRole('checkbox', { name: 'Verified' }).waitFor();
}

/** Signs up through the form and confirms the email. Ends on /app. */
export async function signUp(page: Page, email: string) {
	await signUpForm(page, email);
	await confirmEmail(page, email);
	await page.waitForURL('**/app**');
}

/** Sends the sign-up form. Ends on /check-email, the address not confirmed. */
export async function signUpForm(page: Page, email: string) {
	await open(page, '/signup');
	await page.getByLabel('Name').fill('E2E Learner');
	await page.getByLabel('Work or personal email').fill(email);
	await page.getByRole('checkbox', { name: /I accept the terms/ }).check();
	await captchaSolved(page);
	await page.getByRole('button', { name: 'Create account', exact: true }).click();
	await page.waitForURL(/\/check-email(\?|$)/);
}

/** Signs in with a code from the email (proves the mailbox). `path`: the sign-in page with its ?next. */
export async function emailCode(page: Page, email: string, path = '/login') {
	await open(page, path);
	await page.getByLabel('Email').fill(email);
	const send = page.getByRole('button', { name: 'Email me a code' });
	const sent = page.getByLabel('Code from the email');
	const limited = page.getByText('Too many codes');
	// Codes allow 3 sends per minute per address; the suite sends more often.
	let since = 0;
	for (let i = 0; i < 5; i++) {
		since = Date.now() - 1_000;
		await send.click();
		const ok = await Promise.race([
			sent.waitFor().then(() => true),
			limited.waitFor().then(() => false)
		]);
		if (ok) break;
		await page.waitForTimeout(15_000);
	}
	const code = await fromMail(email, /sign-in code:\s+(\d{6})/, since);
	await page.getByLabel('Code from the email').fill(code);
	// Code sign-ins allow 3 a minute per address, and every worker signs in from 127.0.0.1.
	const alert = page.getByRole('alert');
	for (let i = 0; i < 5; i++) {
		await page.getByRole('button', { name: 'Sign in with the code' }).click();
		const left = await Promise.race([
			alert.waitFor().then(() => false),
			page.waitForURL((u) => !u.pathname.endsWith('/login')).then(() => true)
		]);
		if (left || !(await alert.textContent())?.includes('Too many attempts')) return;
		await page.waitForTimeout(15_000);
	}
}

/** WCAG 2.2 A and AA rules that axe can decide on its own. */
export async function axe(page: Page, path: string) {
	// The hero terminal fades its lines in on a loop: axe would measure them mid-fade.
	// Under reduced motion every line shows its final colours.
	await page.emulateMedia({ reducedMotion: 'reduce' });
	// An error page would pass the audit and hide the page it stands for.
	expect((await page.goto(path))?.status(), path).toBe(200);
	await page.waitForLoadState('networkidle');
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
		.analyze();
	const found = violations.map(
		(v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`
	);
	expect(found, path).toEqual([]);
}
