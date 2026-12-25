import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import postgres from 'postgres';
import { login, open } from './helpers.ts';

// Practice exams (ADR 0012). The lab is faked like in resilience.e2e.ts: /api/env, the two
// exam calls that run scripts in the VM (setup and check) and the terminal socket. Start,
// flags, the clock, finish and the result are the real server.
const USER = 'exam@example.test'; // Exam Pass, scripts/seed.ts

async function fakeLab(page: Page) {
	const lab = {
		setups: [] as number[],
		checks: [] as number[],
		typed: '',
		stops: 0,
		sockets: [] as WebSocketRoute[]
	};
	await page.route('**/api/env', (r) => {
		const now = Date.now();
		if (r.request().method() === 'DELETE') lab.stops++;
		return r.fulfill({
			json: {
				env: {
					id: 'e2e-env',
					state: 'ready',
					size: 'small',
					expiresAt: new Date(now + 2 * 3600_000).toISOString(),
					requestedAt: new Date(now - 5000).toISOString(),
					readyAt: new Date(now).toISOString(),
					idleMinutes: 30,
					queue: 0
				},
				lastError: null,
				terminal: { url: 'ws://localhost/e2e-term', token: 't' },
				plan: {
					id: 'pass',
					name: 'Exam Pass',
					minutesTotal: 3600,
					minutesUsed: 0,
					sizes: ['small']
				}
			}
		});
	});
	for (const action of ['setup', 'check'] as const)
		await page.route(`**/api/exam/${action}`, (r) => {
			const { position } = r.request().postDataJSON();
			(action === 'setup' ? lab.setups : lab.checks).push(position);
			return r.fulfill({ json: { ok: true } });
		});
	await page.routeWebSocket(/e2e-term/, (ws) => {
		lab.sockets.push(ws);
		ws.onMessage((m) => {
			if (typeof m !== 'string') lab.typed += Buffer.from(m).toString();
		});
		ws.send('kubelab:~# ');
	});
	return lab;
}

/** A failed earlier run may have left an exam running: finish it first. */
async function finishLeftover(page: Page) {
	await open(page, '/app/exams');
	const resume = page.getByRole('link', { name: /^Continue/ });
	if (!(await resume.isVisible())) return;
	await resume.click();
	await page.getByRole('banner').getByRole('button', { name: 'Finish exam' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Finish exam' }).click();
	await page.waitForURL('**/result');
}

test('start an exam, work and flag tasks, finish, read the result', async ({ page }) => {
	const lab = await fakeLab(page);
	await login(page, USER);
	await finishLeftover(page);
	// Finishing a leftover exam set up and checked its tasks too: count only this one.
	lab.setups.length = lab.checks.length = 0;

	// Start
	await open(page, '/app/exams');
	await expect(page.getByRole('heading', { name: 'Practice exams' })).toBeVisible();
	await page
		.locator('.card')
		.filter({
			has: page.getByRole('heading', { name: 'Kubernetes practice exam', exact: true })
		})
		.getByRole('link', { name: /^Start/ })
		.click();
	await expect(page.getByRole('heading', { name: 'Kubernetes practice exam' })).toBeVisible();
	await page.getByRole('button', { name: 'Start exam' }).click();
	await page.waitForURL(/\/app\/exams\/kubernetes\/[0-9a-f-]{36}$/);
	const runner = page.url();

	await expect(page.getByRole('timer', { name: /^Time left: \d\d:\d\d$/ })).toHaveText(
		/^(60:00|59:\d\d)$/
	);
	const tasks = page.getByRole('navigation', { name: 'Tasks' }).getByRole('button');
	await expect(tasks).toHaveCount(10);
	await expect.poll(() => lab.setups.length).toBe(10);
	expect(lab.setups[0]).toBe(1);
	await expect(page.getByText('10 of 10 ready')).toBeVisible();
	await expect(page.getByRole('button', { name: /hint|solution/i })).toHaveCount(0);

	// Answer: type in the terminal, flag task 1, move on.
	await expect.poll(() => lab.sockets.length).toBe(1);
	await page.getByRole('application').click();
	await page.keyboard.type('kubectl get pods -A\n');
	await expect.poll(() => lab.typed).toContain('kubectl get pods -A');

	await page.getByRole('button', { name: 'Flag for review' }).click();
	await expect(page.getByRole('button', { name: 'Flagged', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await page.getByRole('button', { name: 'Next' }).click();
	await expect(page.getByText('Task 2 of 10').first()).toBeVisible();
	// Leaving a task stores its checks.
	await expect.poll(() => lab.checks).toContain(1);
	// A lab that lost its setups gets the open task set up again on request.
	await page.getByRole('button', { name: 'Set up this task again' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Set up again' }).click();
	await expect.poll(() => lab.setups.length).toBe(11);
	expect(lab.setups.at(-1)).toBe(2);

	// Stop lab asks first: the clock keeps running while the lab is stopped.
	await page.getByRole('button', { name: 'Stop lab' }).click();
	const stop = page.getByRole('dialog', { name: 'Stop the lab?' });
	await expect(stop).toContainText('The exam clock keeps running');
	await stop.getByRole('button', { name: 'Cancel' }).click();
	await expect(stop).toBeHidden();
	expect(lab.stops).toBe(0);
	await page.getByRole('button', { name: 'Stop lab' }).click();
	await stop.getByRole('button', { name: 'Stop lab' }).click();
	await expect.poll(() => lab.stops).toBe(1);

	// The flag and the clock live on the server.
	await page.reload();
	await expect(page.getByRole('button', { name: 'Task 1, flagged' })).toBeVisible();
	await expect(page.getByRole('timer', { name: /^Time left: \d\d:\d\d$/ })).toHaveText(
		/^(60:00|59:\d\d)$/
	);

	// Exercises, hints and solutions are locked while the exam runs.
	await page.goto('/app/learn/kubernetes-basics/introduction/get-kubectl-version');
	await page.waitForURL(runner);

	// Finish. The fake setups left the server's tasks unprepared, so the page sets them up again.
	await expect(page.getByText('10 of 10 ready')).toBeVisible();
	lab.checks = [];
	await page.getByRole('banner').getByRole('button', { name: 'Finish exam' }).click();
	const confirm = page.getByRole('dialog', { name: 'Finish the exam?' });
	await expect(confirm).toContainText('1 task is still flagged');
	await confirm.getByRole('button', { name: 'Finish exam' }).click();
	await page.waitForURL(`${runner}/result`);
	expect(lab.checks.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

	// Result: the fake lab ran no checks on the server, so every task scores 0.
	await expect(page.getByRole('heading', { name: 'Not passed' })).toBeVisible();
	await expect(page.getByText('0%', { exact: true })).toBeVisible();
	await expect(page.getByText('0 of 10 tasks completed.')).toBeVisible();
	await expect(page.getByText('Not checked')).toHaveCount(10);
	await expect(page.getByRole('link', { name: /Review the exercise/ })).toHaveCount(10);
	await expect(page.getByText(/certificate/)).toContainText('does not issue a certificate');

	// The attempt is listed, and the exercises are open again.
	await open(page, '/app/exams');
	await expect(
		page.getByRole('link', { name: /Kubernetes practice exam.*0%.*Not passed/ }).first()
	).toBeVisible();
	await page.goto('/app/learn/kubernetes-basics/introduction/get-kubectl-version');
	await expect(page).toHaveURL(/\/app\/learn\//);
});

test('a free account sees the exam with an upgrade prompt and cannot start it', async ({
	page
}) => {
	await login(page, 'new@example.test');
	await open(page, '/app/exams/kubernetes');
	await expect(
		page.getByText(/^Practice exams are part of the Exam Pass( \(.+, 90 days\))? and Pro$/)
	).toBeVisible();
	// The plan the wall names is one click from its review page.
	await expect(page.getByRole('link', { name: 'Buy Exam Pass' })).toHaveAttribute(
		'href',
		'/app/checkout?plan=pass'
	);
	await expect(page.getByRole('link', { name: 'See plans' })).toHaveAttribute('href', '/pricing');
	await expect(page.getByRole('button', { name: 'Start exam' })).toHaveCount(0);

	const r = await page.request.post('/api/exam/start', {
		data: { exam: 'kubernetes' },
		headers: { origin: new URL(page.url()).origin }
	});
	expect(r.status()).toBe(409);
	expect((await r.json()).message).toContain('Pro and Exam Pass');
});

test('an exam that takes more lab time than is left offers an hour pack', async ({ page }) => {
	// Its own Pro account: no other test can leave an exam running on it.
	const sql = postgres(process.env.DATABASE_URL!);
	const id = `e2e-exam-hours-${Date.now()}`;
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'E2E Short', ${`${id}@example.test`}, true, now(), now())`;
	await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
		VALUES (${'sub_' + id}, ${id}, 'cus_e2e', 'pro', 'active', 1, now() + interval '20 days')`;
	try {
		// No lab runs, and 10 of the plan's minutes are left: the exam takes 60.
		await page.route('**/api/env', (r) =>
			r.fulfill({
				json: {
					env: null,
					lastError: null,
					stopReason: null,
					saved: true,
					terminal: null,
					plan: {
						id: 'pro',
						name: 'Pro',
						minutesTotal: 3600,
						minutesUsed: 3590,
						sizes: ['small']
					},
					now: Date.now()
				}
			})
		);
		await login(page, `${id}@example.test`, '/app/exams/kubernetes');
		await expect(
			page.getByText('The exam takes 60 min of lab time. You have 10 min left this month.')
		).toBeVisible();
		await expect(page.getByRole('button', { name: 'Start exam' })).toBeDisabled();
		await page.getByRole('link', { name: 'Add 20 hours' }).click();
		await expect(page).toHaveURL(/\/app\/checkout\?plan=hours$/);
		await expect(page.getByRole('heading', { name: 'Check your purchase' })).toBeVisible();
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});
