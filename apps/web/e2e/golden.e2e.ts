import { expect, test, type Page } from '@playwright/test';

const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:58025';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'kubelab-demo-pass'; // scripts/seed.ts

/** Dev pages hydrate late; a click before that submits the form natively. */
async function open(page: Page, path: string) {
	await page.goto(path);
	await page.waitForLoadState('networkidle');
}

async function login(page: Page, email: string) {
	await open(page, '/login');
	await page.getByLabel('Email').fill(email);
	await page.getByLabel('Password').fill(PASSWORD);
	const submit = page.getByRole('button', { name: 'Sign in', exact: true });
	const limited = page.getByText('Too many attempts');
	// Sign-in allows 3 tries per 10 s per address; the suite logs in more often.
	for (let i = 0; i < 4; i++) {
		await submit.click();
		const done = await Promise.race([
			page.waitForURL('**/app').then(() => true),
			limited.waitFor().then(() => false)
		]);
		if (done) return;
		await page.waitForTimeout(10_000);
	}
	throw new Error('sign-in stayed rate limited');
}

/** The verification link from the newest mail to `to`, polled from Mailpit. */
async function verifyLink(to: string) {
	for (let i = 0; i < 30; i++) {
		const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
		const { messages } = await r.json();
		if (messages?.length) {
			const m = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
			const url = /https?:\/\/\S+verify-email\S+/.exec(m.Text)?.[0];
			if (url) return url;
		}
		await new Promise((r) => setTimeout(r, 500));
	}
	throw new Error(`no verification mail for ${to}`);
}

test('public pages render', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Break a cluster');
	await page.goto('/pricing');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('lab hours');
	await page.goto('/courses');
	await expect(page.getByRole('heading', { name: 'Courses' })).toBeVisible();
});

test('sign up, confirm the email, land on the dashboard', async ({ page }) => {
	const email = `e2e-${Date.now()}@example.test`;
	await open(page, '/signup');
	await page.getByLabel('Name').fill('E2E Learner');
	await page.getByLabel('Work or personal email').fill(email);
	await page.getByLabel('Password').fill(`${PASSWORD}-${Date.now()}`);
	await page.getByRole('checkbox').check();
	await page.getByRole('button', { name: 'Create account', exact: true }).click();
	await page.waitForURL('**/check-email');
	await expect(page.getByText(email)).toBeVisible();

	await page.goto(await verifyLink(email));
	await page.waitForURL('**/app**');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E');
});

test('a learner with progress sees streak, level and the next exercise', async ({ page }) => {
	await login(page, 'learner@example.test');
	await expect(page.getByRole('heading', { name: /Welcome back, Grace/ })).toBeVisible();
	await expect(page.getByText(/^(Continue|Up next)$/).first()).toBeVisible();
	await expect(page.getByText('Finished Linux basics')).toBeVisible();
});

test('a teacher sees the live workshop', async ({ page }) => {
	await login(page, 'teacher@example.test');
	await page.goto('/app/teach');
	await expect(page.getByText('Kubernetes basics, half day')).toBeVisible();
});

test('a learner cannot open the admin pages', async ({ page }) => {
	await login(page, 'new@example.test');
	await page.goto('/admin');
	await page.waitForURL('**/app');
});

test('an admin can open the admin pages', async ({ page }) => {
	await login(page, 'admin@example.test');
	await page.goto('/admin');
	await expect(page).toHaveURL(/\/admin$/);
});
