import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { loadContent } from '../src/lib/server/content.ts';
import { PASSWORD, login, open, signUp } from './helpers.ts';

// scripts/seed.ts: the learner holds a Linux basics certificate for "Grace Hopper".
async function certId() {
	const sql = postgres(process.env.DATABASE_URL!);
	const [c] = await sql`SELECT c.id FROM certificate c JOIN "user" u ON u.id = c.user_id
		WHERE u.email = 'learner@example.test' AND c.course_id = 'linux-basics'`;
	await sql.end();
	return c.id as string;
}

test('the owner shares a certificate and copies its badge', async ({ page }) => {
	const id = await certId();
	await login(page, 'learner@example.test');
	await open(page, `/c/${id}`);
	const base = new URL(page.url()).origin;

	// A shared link previews with the name and the course's card.
	await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
		'content',
		'Grace Hopper: Linux basics certificate · KubeLab'
	);
	await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
		'content',
		`${base}/og/course-linux-basics.png`
	);
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
	await expect(page.getByRole('link', { name: 'Post on LinkedIn' })).toHaveAttribute(
		'href',
		`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(`${base}/c/${id}`)}`
	);

	const badge = page.getByRole('img', { name: 'KubeLab: Linux basics completed' });
	await expect
		.poll(() => badge.evaluate((i: HTMLImageElement) => i.naturalWidth))
		.toBeGreaterThan(100);
	expect(await page.getByLabel('Markdown').inputValue()).toBe(
		`[![KubeLab: Linux basics completed](${base}/c/${id}/badge.svg)](${base}/c/${id})`
	);

	const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
	expect(violations.map((v) => v.id)).toEqual([]);
});

test('anyone gets the badge, without a name, and a visitor gets no share buttons', async ({
	page,
	request
}) => {
	const id = await certId();
	const r = await request.get(`/c/${id}/badge.svg`);
	expect(r.status()).toBe(200);
	expect(r.headers()['content-type']).toContain('image/svg+xml');
	const svg = await r.text();
	expect(svg).toContain('Linux basics completed');
	expect(svg).not.toContain('Grace');
	expect((await request.get('/c/00000000-0000-4000-8000-000000000000/badge.svg')).status()).toBe(
		404
	);
	expect((await request.get('/c/nope/badge.svg')).status()).toBe(404);

	await open(page, `/c/${id}`);
	await expect(page.getByRole('heading', { name: 'Linux basics' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Post on LinkedIn' })).toHaveCount(0);
	await expect(page.getByLabel('Markdown')).toHaveCount(0);
});

test('a learner who finished on Free gets the certificate once they upgrade', async ({ page }) => {
	const email = `e2e-cert-${Date.now()}@example.test`;
	await signUp(page, email, `${PASSWORD}-${Date.now()}`);
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const certs = () =>
		sql`SELECT id, purchase FROM certificate WHERE user_id = ${u.id} AND course_id = 'linux-basics'`;

	// Linux basics finished on Free: no certificate.
	const linux = loadContent('../../content').find((c) => c.id === 'linux-basics')!;
	for (const e of linux.exercises)
		await sql`INSERT INTO exercise_progress (user_id, exercise_id, checks_passed, checks_total, completed_at)
			VALUES (${u.id}, ${e.id}, 1, 1, now())`;
	await open(page, '/app');
	expect(await certs()).toHaveLength(0);

	// The upgrade lands; the next visit issues it, and only once.
	await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
		VALUES (${'sub_' + u.id}, ${u.id}, 'cus_e2e', 'pro', 'active', 1, now() + interval '30 days')`;
	await open(page, '/app');
	// The purchase is recorded, so withdrawing it takes the certificate back.
	expect((await certs()).map((c) => c.purchase)).toEqual(['sub_' + u.id]);
	await open(page, '/app/courses/linux-basics');
	await expect(page.getByRole('link', { name: 'View certificate' })).toBeVisible();
	expect(await certs()).toHaveLength(1);

	await sql`DELETE FROM "user" WHERE id = ${u.id}`; // cascades
	await sql.end();
});

test('a certificate keeps its exercise count and follows a name change', async ({ page }) => {
	const t = Date.now();
	const email = `e2e-cert-${t}@example.test`;
	await signUp(page, email, `${PASSWORD}-${t}`);
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		// Issued when the course had 3 exercises: the page must not show today's count.
		const [c] = await sql`INSERT INTO certificate (user_id, course_id, name, exercises)
			SELECT id, 'linux-basics', 'jdoe42', 3 FROM "user" WHERE email = ${email} RETURNING id`;
		await open(page, '/app/settings/profile');
		await page.getByLabel('Name', { exact: true }).fill(`Jane Doe ${t}`);
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByText('Saved')).toBeVisible();
		await open(page, `/c/${c.id}`);
		await expect(page.getByText(`Issued to Jane Doe ${t}`)).toBeVisible();
		await expect(
			page.getByText('3 hands-on exercises, each in a VM of its own.')
		).toBeVisible();
		// On a phone the certificate scales down instead of overflowing.
		await page.setViewportSize({ width: 375, height: 800 });
		const cert = page.getByRole('article', { name: 'Certificate' });
		// Laid out at 640 px, so the text fits; shown at the screen's width.
		expect(await cert.evaluate((e) => (e as HTMLElement).offsetWidth)).toBe(640);
		await expect.poll(async () => (await cert.boundingBox())?.width).toBeLessThanOrEqual(343);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			375
		);
	} finally {
		await sql`DELETE FROM "user" WHERE email = ${email}`;
		await sql.end();
	}
});

test('a revoked certificate says so in its title and link preview', async ({ page }) => {
	const id = `e2e-revoked-${Date.now()}`;
	const sql = postgres(process.env.DATABASE_URL!);
	try {
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id}, 'Ada', ${`${id}@example.test`}, true, now(), now())`;
		const [c] =
			await sql`INSERT INTO certificate (user_id, course_id, name, exercises, revoked_at)
			VALUES (${id}, 'linux-basics', 'Ada', 11, now()) RETURNING id`;
		await open(page, `/c/${c.id}`);
		await expect(page.getByRole('alert')).toContainText(
			/This certificate was revoked on \d{1,2} [A-Z][a-z]+ \d{4}\./
		);
		// A chat or LinkedIn preview must not claim the course was completed.
		await expect(page).toHaveTitle(/revoked/);
		await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
			'content',
			/^This certificate was revoked\./
		);
	} finally {
		await sql`DELETE FROM certificate WHERE user_id = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});

test.describe('before the page script runs', () => {
	test.use({ javaScriptEnabled: false, viewport: { width: 375, height: 800 } });

	test('a phone shows no cut-off certificate', async ({ page }) => {
		await page.goto(`/c/${await certId()}`);
		await expect(page.getByText('Issued to Grace Hopper')).toBeVisible();
		// Unscaled, the 640 px card runs off the screen: it waits for the script to scale it.
		await expect(page.getByRole('article', { name: 'Certificate' })).toBeHidden();
	});
});
