import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { loadContent } from '../src/lib/server/content.ts';
import {
	captchaSolved,
	fromMail,
	login,
	open,
	signUp,
	verifyLink,
	skipIfNarrow
} from './helpers.ts';

/** The paywall_view walls a learner met (seenWall() in src/lib/paywall.ts). */
async function walls(email: string) {
	const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
	const rows = await sql<{ wall: string }[]>`SELECT e.props->>'wall' AS wall FROM event e
		JOIN "user" u ON u.id = e.user_id WHERE u.email = ${email} AND e.name = 'paywall_view'`;
	await sql.end();
	return rows.map((r) => r.wall);
}

test('public pages render', async ({ page }) => {
	// open waits out the reload a cold dev server sends once it has bundled its dependencies.
	await open(page, '/');
	await expect(page.getByRole('heading', { level: 1 })).toContainText(
		'Your own Kubernetes cluster'
	);
	await page.goto('/pricing');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Start free');
	await page.goto('/courses');
	await expect(page.getByRole('heading', { name: 'Courses' })).toBeVisible();
});

test('sign up, confirm the email, land on the dashboard', async ({ page }) => {
	const email = `e2e-${Date.now()}@example.test`;
	await open(page, '/signup');
	await page.getByLabel('Name').fill('E2E Learner');
	await page.getByLabel('Work or personal email').fill(email);
	await page.getByRole('checkbox', { name: /I accept the terms/ }).check();
	await captchaSolved(page);
	await page.getByRole('button', { name: 'Create account', exact: true }).click();
	await page.waitForURL(/\/check-email(\?|$)/);
	await expect(page.getByText(email)).toBeVisible();

	const link = await verifyLink(email);
	// The confirmation lands with a funnel marker, which the page drops after counting it.
	expect(new URL(link).searchParams.get('callbackURL')).toBe('/app?welcome=email');
	await page.goto(link);
	// A button, not the link, confirms: mail scanners open links too.
	await page.getByRole('button', { name: 'Confirm email' }).click();
	await page.waitForURL('**/app');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E');
	expect(await fromMail(email, /(Start learning)/)).toBeTruthy();

	const sql = postgres(process.env.DATABASE_URL!);
	const events = await sql`SELECT e.name, e.props FROM event e JOIN "user" u ON u.id = e.user_id
		WHERE u.email = ${email} AND e.name IN ('signup', 'email_verified') ORDER BY e.created_at`;
	await sql.end();
	expect(events.map((e) => [e.name, e.props])).toEqual([
		['signup', { method: 'email' }],
		['email_verified', { method: 'email' }]
	]);
});

test('a learner with progress sees streak, level and the next exercise', async ({ page }) => {
	await login(page, 'learner@example.test');
	await expect(page.getByRole('heading', { name: /Welcome back, Grace/ })).toBeVisible();
	await expect(page.getByText(/^Why this one:/)).toBeVisible();
	await expect(page.getByText('Finished Linux basics')).toBeVisible();
});

test('a course page shows every exercise title in full on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await login(page, 'learner@example.test');
	await open(page, '/app/courses/kubernetes-basics');
	const titles = page.getByRole('main').locator('ol a > span.flex-1');
	await expect(titles.last()).toBeVisible();
	const cut = await titles.evaluateAll((spans) =>
		spans.filter((s) => s.scrollWidth > s.clientWidth).map((s) => s.textContent!.trim())
	);
	expect(cut).toEqual([]);
});

test('after a course, Up next follows the learning path', async ({ page }) => {
	const email = `path-${Date.now()}@example.test`;
	await signUp(page, email);
	// Linux basics done and nothing else started: Containers follows it (course.yaml `after`).
	const linux = loadContent('../../content').find((c) => c.id === 'linux-basics')!;
	const sql = postgres(process.env.DATABASE_URL!);
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	for (const e of linux.exercises)
		await sql`INSERT INTO exercise_progress (user_id, exercise_id, checks_total, checks_passed, completed_at)
			VALUES (${u.id}, ${e.id}, 1, 1, now())`;
	await sql.end();
	await page.reload();
	await expect(page.getByText(/^Containers · \S/)).toBeVisible();
	await expect(
		page.getByText('Why this one: Containers is next on your path. You finished Linux basics.')
	).toBeVisible();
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

test('an error a reload cannot fix offers no Try again', async ({ page }) => {
	await login(page, 'learner@example.test');
	for (const [path, text] of [
		['/app/teach', 'Workshops are for site admins'],
		['/app/exams/nope', 'This exam does not exist']
	]) {
		await page.goto(path);
		await expect(page.getByText(text)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Try again' }), path).toHaveCount(0);
	}
});

test('a 404 says what to do, not "Not found" twice', async ({ page }) => {
	await login(page, 'learner@example.test');
	// The SvelteKit router's "Not Found" and a route's own "Not found".
	for (const path of ['/app/no-such-page', '/app/checkout']) {
		await page.goto(path);
		await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
		await expect(
			page.getByText('Check the address, or start again from the home page.')
		).toBeVisible();
		await expect(page.getByText(/^Not found$/i), path).toHaveCount(0);
	}
});

test('a free learner who opens an advanced exercise lands on its course page', async ({ page }) => {
	skipIfNarrow();
	await login(page, 'new@example.test');
	await page.goto('/app/learn/kubernetes-advanced/autoscaling/fix-hpa-unknown');
	await page.waitForURL('**/app/courses/kubernetes-advanced');
	await expect(page.getByRole('heading', { name: 'Kubernetes advanced' })).toBeVisible();
	// Both walls count for the Paywall block on /admin/insights: the redirect and the course page.
	await expect
		.poll(() => walls('new@example.test'))
		.toEqual(expect.arrayContaining(['course_page', 'locked_exercise']));
	// On a phone its badge takes a line of its own, so the title keeps the row's width.
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.getByText('Free to try', { exact: true })).toBeVisible();
	const title = page.getByText('Autoscale a Deployment with an HPA', { exact: true });
	expect((await title.boundingBox())!.height).toBeLessThanOrEqual(42);
	// The wall names Pro and leads straight to its review page.
	await expect(page.getByRole('link', { name: 'Unlock with Pro' }).first()).toHaveAttribute(
		'href',
		'/app/checkout?plan=pro'
	);
	// The first exercise of a locked course is free to try.
	await page.getByRole('link', { name: 'Try the first exercise free' }).last().click();
	await page.waitForURL('**/app/learn/kubernetes-advanced/autoscaling/create-hpa');
});

// Free ends at two walls in the workspace. Both name the plans and lead to their review pages.
test('in the workspace a free learner sees which plans lift a wall', async ({ page }) => {
	skipIfNarrow();
	// The lab is faked: CI has no lab plane.
	const lab = { left: 60 };
	await page.route('**/api/env', (r) => {
		const now = new Date().toISOString();
		return r.fulfill({
			json: {
				env: lab.left > 0 && {
					id: 'e2e-env',
					state: 'ready',
					size: 'small',
					expiresAt: new Date(Date.now() + 3600_000).toISOString(),
					requestedAt: now,
					readyAt: now,
					idleMinutes: 0,
					queue: 0
				},
				lastError: null,
				terminal: lab.left > 0 ? { url: 'ws://localhost/e2e-term', token: 't' } : null,
				plan: {
					id: 'free',
					name: 'Free',
					once: true,
					minutesTotal: 120,
					minutesUsed: 120 - lab.left,
					sizes: ['small'],
					// Free buys packs while the Week Pass is not for sale (mayBuyPacks in lab.ts).
					packs: true
				}
			}
		});
	});
	await page.route('**/api/exercise/**', (r) =>
		r.fulfill({
			json: r.request().url().endsWith('/check')
				? { results: [{ title: 'ok', passed: true }], total: 1, passed: 1 }
				: {}
		})
	);
	await page.routeWebSocket(/e2e-term/, (ws) => ws.send('kubelab:~# '));
	const tagged = (plan: string, position: string) =>
		new RegExp(
			`plausible-event-name=Choose\\+plan plausible-event-plan=${plan} plausible-event-position=${position}`
		);

	// The free first exercise of a Pro course: the second one is locked.
	await login(page, 'new@example.test', '/app/learn/kubernetes-advanced/autoscaling/create-hpa');
	const footer = page.locator('#task footer');
	// No link leads into the redirect to the course page.
	await expect(footer.getByRole('link', { name: 'Next' })).toHaveCount(0);
	await expect(page.getByLabel('Next exercise')).not.toHaveAttribute('href');
	await footer.getByRole('button', { name: /^Check/ }).click();
	await expect(footer.getByRole('paragraph').last()).toHaveText(
		'This was the free exercise of this course. The rest needs Pro or an Exam Pass.'
	);
	const pro = footer.getByRole('link', { name: 'Get Pro' });
	await expect(pro).toHaveAttribute('href', '/app/checkout?plan=pro');
	await expect(pro).toHaveClass(tagged('pro', 'exercise-wall'));
	const pass = footer.getByRole('link', { name: 'Exam Pass' });
	await expect(pass).toHaveAttribute('href', '/app/checkout?plan=pass');
	await expect(pass).toHaveClass(tagged('pass', 'exercise-wall'));
	await expect.poll(() => walls('new@example.test')).toContain('chapter_end');

	// Every free hour used.
	lab.left = 0;
	await page.reload();
	await expect(page.getByText('You used all your lab hours')).toBeVisible();
	await expect.poll(() => walls('new@example.test')).toContain('hours_out');
	await expect(page.getByText(/Exam Pass is the same for 90 days, paid once\./)).toBeVisible();
	await expect(page.getByRole('link', { name: 'Get Pro' })).toHaveAttribute(
		'href',
		'/app/checkout?plan=pro'
	);
	await expect(page.getByRole('link', { name: 'Get Pro' })).toHaveClass(
		tagged('pro', 'hours-wall')
	);
	await expect(page.getByRole('link', { name: 'Add 20 hours' })).toHaveAttribute(
		'href',
		'/app/settings/billing#hours-h'
	);
	const buy = page.getByRole('link', { name: 'Buy Exam Pass' });
	await expect(buy).toHaveClass(tagged('pass', 'hours-wall'));
	await buy.click();
	await expect(page).toHaveURL(/\/app\/checkout\?plan=pass$/);
});

test('an admin without a passkey is sent to add one', async ({ page }) => {
	// A fresh admin: login() gives the seeded one a stand-in passkey.
	const email = `e2e-admin-${Date.now()}@example.test`;
	await signUp(page, email);
	const sql = postgres(process.env.DATABASE_URL!);
	await sql`UPDATE "user" SET role = 'admin' WHERE email = ${email}`;
	await sql.end();
	await page.goto('/admin');
	await page.waitForURL('**/app/settings/security?required=admin');
	await expect(page.getByText('Admins need a passkey')).toBeVisible();
});

test('a learner downloads their data without secrets', async ({ page }) => {
	await login(page, 'learner@example.test');
	// A running exam keeps its check results on the server: the export must not show them.
	const sql = postgres(process.env.DATABASE_URL!);
	const [a] = await sql`INSERT INTO exam_attempt (user_id, exam_id, seed, deadline_at)
		SELECT id, 'kubernetes', 1, now() + interval '1 hour' FROM "user" WHERE email = 'learner@example.test'
		RETURNING id`;
	await sql`INSERT INTO exam_task (attempt_id, position, exercise_id, checks_passed, checks_total)
		VALUES (${a.id}, 1, 'kubernetes-basics/first-steps/run-pod', 2, 3)`;
	const res = await page.request.get('/app/settings/account/export').finally(async () => {
		await sql`DELETE FROM exam_attempt WHERE id = ${a.id}`;
		await sql.end();
	});
	expect(res.headers()['content-disposition']).toContain('attachment');
	const body = await res.text();
	const data = JSON.parse(body);
	expect(data.profile.email).toBe('learner@example.test');
	expect(data.progress.length).toBeGreaterThan(0);
	for (const k of ['exams', 'examTasks', 'workshopsYouRan', 'newsletter'])
		expect(data).toHaveProperty(k);
	expect(data.exams.map((x: { id: string }) => x.id)).toContain(a.id);
	expect(data.examTasks.filter((x: { attemptId: string }) => x.attemptId === a.id)).toEqual([]);
	expect(body).not.toContain('resolvedBy');
	expect(body).not.toMatch(/"(password|token|accessToken|refreshToken|secret|publicKey)"/);
});

test('organizations change only through the team page, which counts seats', async ({ page }) => {
	await login(page, 'learner@example.test');
	const origin = new URL(page.url()).origin;
	const r = await page.request.post('/api/auth/organization/invite-member', {
		headers: { origin },
		data: { email: 'someone@example.test', role: 'member' }
	});
	expect(r.status()).toBe(404);
});

test('offline, a link keeps the working page and says why', async ({ page, context }) => {
	await open(page, '/pricing');
	await context.setOffline(true);
	const banner = page.getByText('You are offline. KubeLab reconnects when your network is back.');
	await expect(banner).toBeVisible();
	await page.getByRole('banner').getByRole('link', { name: 'Courses' }).click();
	await page.waitForTimeout(1000);
	await context.setOffline(false);
	expect(new URL(page.url()).pathname).toBe('/pricing');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
