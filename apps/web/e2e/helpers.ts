import AxeBuilder from '@axe-core/playwright';
import { createHmac } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

export const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:58025';
export const PASSWORD = process.env.DEMO_PASSWORD ?? 'kubelab-demo-pass'; // scripts/seed.ts

/** Dev pages hydrate late; a click before that submits the form natively. */
export async function open(page: Page, path: string) {
	await page.goto(path);
	await page.waitForLoadState('networkidle');
}

/** Password sign-in, retried while rate limited. Waits for `landing`. */
export async function login(page: Page, email: string, password = PASSWORD, landing = '**/app') {
	await open(page, '/login');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	const submit = page.getByRole('button', { name: 'Sign in', exact: true });
	const limited = page.getByText('Too many attempts');
	// Sign-in allows 3 tries per 10 s per address; the suite logs in more often.
	for (let i = 0; i < 4; i++) {
		await submit.click();
		const done = await Promise.race([
			page.waitForURL(landing).then(() => true),
			limited.waitFor().then(() => false)
		]);
		if (done) return;
		await page.waitForTimeout(10_000);
	}
	throw new Error('sign-in stayed rate limited');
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
export async function signUp(page: Page, email: string, password: string) {
	await signUpForm(page, email, password);
	await confirmEmail(page, email);
	await page.waitForURL('**/app**');
}

/** Sends the sign-up form. Ends on /check-email, the address not confirmed. */
export async function signUpForm(page: Page, email: string, password: string) {
	await open(page, '/signup');
	await page.getByLabel('Name').fill('E2E Learner');
	await page.getByLabel('Work or personal email').fill(email);
	await page.getByLabel('Password', { exact: true }).fill(password);
	await page.getByRole('checkbox', { name: /I accept the terms/ }).check();
	await captchaSolved(page);
	await page.getByRole('button', { name: 'Create account', exact: true }).click();
	await page.waitForURL(/\/check-email(\?|$)/);
}

/** RFC 6238 code (SHA-1, 30 s, 6 digits) for a base32 secret. */
export function totp(secret: string, at = Date.now()) {
	const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
	const bits = [...secret.replace(/=+$/, '').toUpperCase()]
		.map((c) => abc.indexOf(c).toString(2).padStart(5, '0'))
		.join('');
	const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
	const h = createHmac('sha1', key).update(counter).digest();
	const code = h.readUInt32BE(h[19] & 15) & 0x7fffffff;
	return String(code % 1_000_000).padStart(6, '0');
}

/** Signs in with a code from the email (proves the mailbox). */
export async function emailCode(page: Page, email: string) {
	await open(page, '/login');
	await page.getByRole('button', { name: 'Email me a code' }).click();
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
	const code = await fromMail(email, /sign-in code: (\d{6})/, since);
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

/**
 * Turns on two-factor on /app/settings/security and saves the backup codes.
 * /two-factor/* allows 3 calls per 10 s per address, which parallel specs share, so each call retries.
 */
export async function enableTwoFactor(page: Page, password: string) {
	await page.getByRole('button', { name: 'Turn on two-factor sign-in' }).click();
	await page.getByLabel('Your password').fill(password);
	const retry = async (button: string, next: ReturnType<Page['getByTestId']>) =>
		expect(async () => {
			await page.getByRole('button', { name: button, exact: true }).click();
			await expect(next).toBeVisible({ timeout: 3_000 });
		}).toPass({ intervals: [5_000], timeout: 40_000 });
	await retry('Continue', page.getByTestId('totp-secret'));
	const secret = (await page.getByTestId('totp-secret').textContent())!.trim();
	await page.getByLabel(/6-digit code/).fill(totp(secret));
	await retry('Turn on', page.getByTestId('backup-codes'));
	const backup = (await page.getByTestId('backup-codes').locator('li').first().textContent())!;
	await page.getByRole('button', { name: 'I saved them' }).click();
	return { secret, backup };
}

/** Submits the /two-factor form, retrying while /two-factor/* is rate limited, until the app opens. */
export async function passTwoFactor(page: Page) {
	await expect(async () => {
		await page.getByRole('button', { name: 'Continue' }).click();
		await page.waitForURL('**/app', { timeout: 3_000 });
	}).toPass({ intervals: [5_000], timeout: 40_000 });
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
