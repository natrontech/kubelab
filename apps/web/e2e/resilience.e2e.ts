import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
import postgres from 'postgres';
import { login, open } from './helpers.ts';

// Lost networks and slow servers. The lab is faked: /api/env and the terminal socket are
// mocked, so CI needs no lab plane. `down` makes the mocks fail like a dropped network.
const EX_ID = 'kubernetes-basics/introduction/get-kubectl-version';
const EX = `/app/learn/${EX_ID}`;
const OTHER_ID = 'kubernetes-basics/introduction/get-clusterinfo';
const OTHER = `/app/learn/${OTHER_ID}`;

async function fakeLab(page: Page) {
	const lab = {
		state: 'ready',
		down: false,
		fail: 0,
		silent: false,
		/** Minutes since the last activity the server saw; PATCH (Keep running) resets it. */
		idle: 0,
		keeps: 0,
		unsaved: false,
		stopReason: null as string | null,
		lastError: null as string | null,
		/** Minutes to the session end, and lab minutes left on the plan. */
		session: 60,
		left: 6000,
		/** The server's clock runs ahead of the browser's by this many ms. */
		skew: 0,
		/** Status codes for a failing start (POST) or stop (DELETE). */
		failPost: 0,
		failDelete: 0,
		starts: [] as string[],
		/** The exercise the lab holds unsolved: the server sets up no other one unasked. */
		held: null as { id: string; title: string } | null,
		sockets: [] as WebSocketRoute[]
	};
	await page.route('**/api/env', (r) => {
		if (lab.down) return r.abort('internetdisconnected');
		if (lab.fail) return r.fulfill({ status: lab.fail, json: { message: 'Bad gateway' } });
		const method = r.request().method();
		if (method === 'POST' && lab.failPost)
			return r.fulfill({
				status: lab.failPost,
				json: { message: 'The start failed in the test.' }
			});
		if (method === 'DELETE' && lab.failDelete)
			return r.fulfill({
				status: lab.failDelete,
				json: { message: 'The stop failed in the test.' }
			});
		const now = Date.now() + lab.skew;
		const ready = lab.state === 'ready';
		if (r.request().method() === 'PATCH') {
			lab.keeps++;
			lab.idle = 0;
		}
		return r.fulfill({
			json: {
				env: lab.state !== 'none' && {
					id: 'e2e-env',
					state: lab.state,
					size: 'small',
					expiresAt: new Date(now + lab.session * 60_000).toISOString(),
					requestedAt: new Date(now - 5000).toISOString(),
					readyAt: ready ? new Date(now).toISOString() : null,
					idleMinutes: 30,
					lastActivityAt: new Date(now - lab.idle * 60_000).toISOString(),
					unsaved: lab.unsaved,
					queue: 0
				},
				lastError: lab.lastError,
				stopReason: lab.stopReason,
				saved: !lab.unsaved,
				terminal: ready ? { url: 'ws://localhost/e2e-term', token: 't' } : null,
				plan: {
					id: 'pro',
					name: 'Pro',
					minutesTotal: 6000,
					minutesUsed: 6000 - lab.left,
					sizes: ['small']
				},
				now
			}
		});
	});
	await page.route('**/api/exercise/**', (r) => {
		if (lab.down) return r.abort('internetdisconnected');
		if (r.request().url().endsWith('/start')) {
			const body = r.request().postDataJSON();
			lab.starts.push(body.id + (body.fresh ? ' fresh' : ''));
			if (lab.held && lab.held.id !== body.id && !body.fresh)
				return r.fulfill({ json: { held: lab.held } });
		}
		return r.fulfill({ json: {} });
	});
	await page.routeWebSocket(/e2e-term/, (ws) => {
		lab.sockets.push(ws);
		// A lab whose agent is gone: the gateway accepts the socket, then closes it.
		if (lab.silent) return ws.close({ code: 1013 });
		ws.send('kubelab:~# ');
	});
	return lab;
}

async function network(page: Page, lab: { down: boolean } | null, online: boolean) {
	if (lab) lab.down = !online;
	await page.context().setOffline(!online);
}

const check = (page: Page) => page.getByRole('button', { name: /^Check/ });

test('a check pressed offline says so and works again online', async ({ page }) => {
	const lab = await fakeLab(page);
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect(check(page)).toBeEnabled();

	await network(page, lab, false);
	await expect(page.getByRole('button', { name: /^Lab: Connection lost/ })).toBeVisible();
	await check(page).click();
	await expect(page.getByRole('alert')).toContainText('You are offline');
	await expect(check(page)).toBeEnabled();

	await network(page, lab, true);
	await expect(page.getByRole('button', { name: /^Lab: Connection lost/ })).toBeHidden();
	await expect(page.getByRole('button', { name: /^Lab: Running/ })).toBeVisible();
});

test('the terminal reconnects after the network comes back', async ({ page }) => {
	const lab = await fakeLab(page);
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect.poll(() => lab.sockets.length).toBe(1);

	await network(page, lab, false);
	await lab.sockets[0].close({ code: 1001 });
	await expect(page.getByText(/Terminal disconnected/)).toBeVisible();
	// Retries while offline fail, and the banner stays.
	await page.waitForTimeout(3000);
	await expect(page.getByText(/Terminal disconnected/)).toBeVisible();

	await network(page, lab, true);
	await expect.poll(() => lab.sockets.length).toBe(2);
	await expect(page.getByText(/Terminal disconnected/)).toBeHidden();
});

test('a network blip during boot does not stall the boot screen', async ({ page }) => {
	const lab = await fakeLab(page);
	lab.state = 'provisioning';
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect(page.getByText(/Booting your lab/)).toBeVisible();

	await network(page, lab, false);
	await expect(page.getByText('No connection. This page reconnects on its own.')).toBeVisible();
	lab.state = 'ready';
	await network(page, lab, true);
	await expect(check(page)).toBeEnabled({ timeout: 10_000 });
	await expect(page.getByText(/Booting your lab/)).toBeHidden();
});

test('sign-in offline shows a message instead of hanging', async ({ page }) => {
	await open(page, '/login');
	await page.getByLabel('Email').fill('learner@example.test');
	await network(page, null, false);
	await expect(page.getByRole('status').getByText('You are offline')).toBeVisible();
	await page.locator('#login-submit').click();
	await expect(page.getByRole('alert')).toContainText('You are offline');
	await expect(page.locator('#login-submit')).toBeEnabled();
	await network(page, null, true);
});

test('a slow page shows a progress bar', async ({ page }) => {
	await login(page, 'learner@example.test');
	await page.route('**/__data.json*', async (r) => {
		await new Promise((x) => setTimeout(x, 2500));
		await r.continue();
	});
	await page
		.getByRole('link', { name: /Linux basics/ })
		.first()
		.click();
	await expect(page.getByRole('progressbar', { name: 'Loading page' })).toBeVisible();
	await page.waitForURL('**/app/courses/**');
	await expect(page.getByRole('progressbar', { name: 'Loading page' })).toBeHidden();
});

test('a server error during boot backs off instead of stopping the boot screen', async ({
	page
}) => {
	const lab = await fakeLab(page);
	lab.state = 'provisioning';
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect(page.getByText(/Booting your lab/)).toBeVisible();
	lab.fail = 502;
	await page.waitForTimeout(2000);
	lab.fail = 0;
	lab.state = 'ready';
	await expect(check(page)).toBeEnabled({ timeout: 10_000 });
});

test('a lab that stops answering says so and offers Stop', async ({ page }) => {
	const lab = await fakeLab(page);
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect.poll(() => lab.sockets.length).toBe(1);
	lab.silent = true;
	await lab.sockets[0].close({ code: 1001 });
	await expect(page.getByText(/Your lab does not answer/)).toBeVisible({ timeout: 20_000 });
	await expect(page.getByRole('button', { name: 'Stop lab' })).toBeVisible();
});

test('going back to an exercise sets it up again after another ran', async ({ page }) => {
	const lab = await fakeLab(page);
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect.poll(() => lab.starts).toEqual([EX_ID]);
	// A reload asks the server, which keeps the learner's work when the lab holds this
	// exercise already (keepIfSetUp). It knows when an exam or another device changed the lab.
	await page.reload();
	await expect(check(page)).toBeEnabled();
	expect(lab.starts).toEqual([EX_ID, EX_ID]);
	// Another exercise's setup deletes this one's namespace: back here, it runs again.
	await open(page, OTHER);
	await expect.poll(() => lab.starts).toEqual([EX_ID, EX_ID, OTHER_ID]);
	await open(page, EX);
	await expect.poll(() => lab.starts).toEqual([EX_ID, EX_ID, OTHER_ID, EX_ID]);
});

// A setup deletes the other exercises' namespaces. The server runs none while the lab holds
// an exercise the learner has not solved (startScript): the page asks instead.
test('opening another exercise keeps an unsolved one until the learner decides', async ({
	page
}) => {
	const lab = await fakeLab(page);
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect(check(page)).toBeEnabled();
	lab.held = { id: EX_ID, title: 'Check the kubectl version' };

	await page.getByRole('link', { name: 'Next exercise' }).click();
	await expect(page).toHaveURL(OTHER);
	const bar = page.getByRole('status').filter({ hasText: 'Your lab still has your work' });
	await expect(bar).toContainText('“Check the kubectl version”, which is not solved');
	await expect(page.getByRole('button', { name: /^Lab: Not set up/ })).toBeVisible();
	await expect(check(page)).toBeDisabled();
	expect(lab.starts).toEqual([EX_ID, OTHER_ID]);
	// Other tabs still read the lab as holding the first exercise.
	expect(await page.evaluate(() => localStorage.getItem('kubelab:setup:e2e-env'))).toBe(EX_ID);

	// Back there the page is ready at once: the server said what the lab holds.
	await bar.getByRole('link', { name: 'Back to that exercise' }).click();
	await expect(page).toHaveURL(EX);
	await expect(check(page)).toBeEnabled();
	await expect(bar).toBeHidden();

	await page.getByRole('link', { name: 'Next exercise' }).click();
	await bar.getByRole('button', { name: 'Set up this exercise' }).click();
	await expect(check(page)).toBeEnabled();
	await expect(bar).toBeHidden();
	expect(lab.starts).toEqual([EX_ID, OTHER_ID, OTHER_ID, `${OTHER_ID} fresh`]);
});

test('an idle lab warns before it stops, and Keep running holds it', async ({ page }) => {
	const lab = await fakeLab(page);
	lab.idle = 28.5;
	await login(page, 'learner@example.test');
	await open(page, EX);
	const keep = page.getByRole('button', { name: 'Keep running' });
	await expect(page.getByText(/stops in 2 min to save your hours/)).toBeVisible();
	await keep.click();
	await expect(keep).toBeHidden();
	expect(lab.keeps).toBe(1);
});

test('a lab says when its restore failed and why it stopped', async ({ page }) => {
	const lab = await fakeLab(page);
	lab.unsaved = true;
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect(page.getByText(/could not restore your saved lab/)).toBeVisible();

	lab.state = 'none';
	lab.stopReason = 'idle';
	await page.getByRole('button', { name: 'Stop', exact: true }).click();
	// The live region says it too.
	await expect(page.getByText('Lab stopped after idle time', { exact: true })).toBeVisible();
	await expect(page.getByText(/^This lab was not saved/)).toBeVisible();
});

test('a failed start or stop stays on screen after the next poll', async ({ page }) => {
	const lab = await fakeLab(page);
	lab.state = 'none';
	lab.failPost = 503;
	await login(page, 'learner@example.test');
	await open(page, EX);
	// The page starts the lab on its own; the poll after the failure must not clear it.
	const started = page.getByText('The start failed in the test.');
	await expect(started).toBeVisible();
	await page.waitForTimeout(2000);
	await expect(started).toBeVisible();

	lab.failPost = 0;
	lab.state = 'ready';
	lab.failDelete = 503;
	await page.getByRole('button', { name: 'Start lab' }).click();
	await expect(started).toBeHidden();
	await page.getByRole('button', { name: 'Stop', exact: true }).click();
	// The lab still runs: the message shows above the terminal.
	const stopped = page.getByRole('alert').filter({ hasText: 'The stop failed in the test.' });
	await expect(stopped).toBeVisible();
	await page.waitForTimeout(2000);
	await expect(stopped).toBeVisible();
});

test('countdowns run on the server clock', async ({ page }) => {
	const lab = await fakeLab(page);
	// The browser is 4 minutes behind: by its own clock the idle stop is 5.5 minutes away.
	lab.skew = 4 * 60_000;
	lab.idle = 28.5;
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect(page.getByText(/stops in 2 min to save your hours/)).toBeVisible();
});

test('the session warning says when the hours run out with it', async ({ page }) => {
	const lab = await fakeLab(page);
	lab.session = 4;
	lab.left = 6;
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect(page.getByText(/This session ends in 4 min/).last()).toContainText(
		'Your lab hours run out with it.'
	);
});

test('a start that waited too long for a VM says so', async ({ page }) => {
	const lab = await fakeLab(page);
	lab.state = 'none';
	lab.lastError = 'no capacity';
	await login(page, 'learner@example.test');
	await open(page, EX);
	await expect(page.getByText('No lab VM was free')).toBeVisible();
	await expect(page.getByText(/stayed busy for 10 minutes/)).toBeVisible();
});

// Below 1024 px the lab's screens sit behind the Terminal tab: its label says when to look.
test('on a phone the Terminal tab says when the lab needs a look', async ({ page }) => {
	const lab = await fakeLab(page);
	lab.state = 'none';
	lab.lastError = 'boot failed';
	await page.setViewportSize({ width: 375, height: 740 });
	await login(page, 'learner@example.test');
	await open(page, EX);
	const tab = page
		.getByRole('group', { name: 'View' })
		.getByRole('button', { name: /^Terminal/ });
	await expect(tab).toHaveText(/^Terminal\s*Lab failed$/);

	await tab.click();
	lab.state = 'ready';
	lab.lastError = null;
	await page.getByRole('button', { name: 'Try again' }).click();
	// A running lab needs no word: the green dot alone.
	await expect(tab).toHaveText('Terminal');
});

// The feedback button exists in the demo only, and Start fresh deletes a saved lab: an
// account whose first lab failed has none.
test('a failed first lab points to Help and offers no Start fresh', async ({ page }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	const id = `e2e-first-${randomUUID().slice(0, 8)}`;
	const fresh = page.getByRole('button', { name: 'Start fresh' });
	try {
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
			VALUES (${id}, 'First', ${`${id}@example.test`}, true, now(), now())`;
		const lab = await fakeLab(page);
		lab.state = 'none';
		lab.lastError = 'boot failed';
		await login(page, `${id}@example.test`, '/');
		await open(page, EX);
		await expect(page.getByText('Your lab did not start')).toBeVisible();
		await expect(fresh).toHaveCount(0);
		await expect(page.getByText(/If it fails twice, write to us under Help/)).toBeVisible();

		// The lab ran in this visit: it is saved when it stops.
		lab.state = 'ready';
		lab.lastError = null;
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect(check(page)).toBeEnabled();
		// The terminal asks for the lab once more as it connects: wait, or it reads the stop early.
		await expect.poll(() => lab.sockets.length).toBe(1);
		lab.state = 'none';
		await page.getByRole('button', { name: 'Stop', exact: true }).click();
		await expect(fresh).toBeVisible();

		// A lab that ran in an earlier visit, and a start that fails now.
		await sql`INSERT INTO environment (user_id, size, state, requested_at, ready_at, stopped_at, expires_at)
			VALUES (${id}, 'small', 'stopped', now() - interval '2 hours', now() - interval '2 hours',
				now() - interval '1 hour', now())`;
		lab.lastError = 'boot failed';
		await page.reload();
		await expect(page.getByText('Your lab did not start')).toBeVisible();
		await expect(fresh).toBeVisible();
	} finally {
		await sql`DELETE FROM environment WHERE user_id = ${id}`;
		await sql`DELETE FROM "user" WHERE id = ${id}`;
		await sql.end();
	}
});

// These forms post through JavaScript; the routes have no form action. A click before the
// page hydrates would post natively and get a 405 page, so the server sends them disabled.
test('auth forms arrive with their submit disabled until the page runs', async ({ request }) => {
	for (const path of ['/login', '/de/login']) {
		const res = await request.get(path, { maxRedirects: 0 });
		expect(res.status(), path).toBe(200);
		const html = await res.text();
		const submits = [...html.matchAll(/<button\b(?![^>]*type="button")[^>]*>/g)].map(
			(b) => b[0]
		);
		expect(submits.length, path).toBeGreaterThan(0);
		expect(
			submits.filter((b) => !/\sdisabled(=|\s|>)/.test(b)),
			path
		).toEqual([]);
	}
});
