import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';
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
		starts: [] as string[],
		sockets: [] as WebSocketRoute[]
	};
	await page.route('**/api/env', (r) => {
		if (lab.down) return r.abort('internetdisconnected');
		if (lab.fail) return r.fulfill({ status: lab.fail, json: { message: 'Bad gateway' } });
		const now = Date.now();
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
					expiresAt: new Date(now + 3600_000).toISOString(),
					requestedAt: new Date(now - 5000).toISOString(),
					readyAt: ready ? new Date(now).toISOString() : null,
					idleMinutes: 30,
					lastActivityAt: new Date(now - lab.idle * 60_000).toISOString(),
					unsaved: lab.unsaved,
					queue: 0
				},
				lastError: null,
				stopReason: lab.stopReason,
				saved: !lab.unsaved,
				terminal: ready ? { url: 'ws://localhost/e2e-term', token: 't' } : null,
				plan: {
					id: 'pro',
					name: 'Pro',
					minutesTotal: 6000,
					minutesUsed: 0,
					sizes: ['small']
				}
			}
		});
	});
	await page.route('**/api/exercise/**', (r) => {
		if (lab.down) return r.abort('internetdisconnected');
		if (r.request().url().endsWith('/start')) lab.starts.push(r.request().postDataJSON().id);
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
	await expect(page.getByText('Connection lost')).toBeVisible();
	await check(page).click();
	await expect(page.getByRole('alert')).toContainText('You are offline');
	await expect(check(page)).toBeEnabled();

	await network(page, lab, true);
	await expect(page.getByText('Connection lost')).toBeHidden();
	await expect(page.getByText(/^Running/)).toBeVisible();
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
	await page.getByLabel('Password').fill('not-the-password');
	await network(page, null, false);
	await expect(page.getByRole('status').getByText('You are offline')).toBeVisible();
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await expect(page.getByRole('alert')).toContainText('You are offline');
	await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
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

test('a reset link requested offline is not reported as sent', async ({ page }) => {
	await open(page, '/forgot-password');
	await page.getByLabel('Email').fill('learner@example.test');
	await network(page, null, false);
	await page.getByRole('button', { name: 'Send reset link' }).click();
	await expect(page.getByRole('alert')).toContainText('You are offline');
	await expect(page.getByText('the link is on its way')).toBeHidden();
	await network(page, null, true);
	await page.getByRole('button', { name: 'Send reset link' }).click();
	await expect(page.getByText('the link is on its way')).toBeVisible();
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
	// A reload keeps the learner's work: no second setup.
	await page.reload();
	await expect(check(page)).toBeEnabled();
	expect(lab.starts).toEqual([EX_ID]);
	// Another exercise's setup deletes this one's namespace: back here, it runs again.
	await open(page, OTHER);
	await expect.poll(() => lab.starts).toEqual([EX_ID, OTHER_ID]);
	await open(page, EX);
	await expect.poll(() => lab.starts).toEqual([EX_ID, OTHER_ID, EX_ID]);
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
	await expect(page.getByText('Lab stopped after idle time')).toBeVisible();
	await expect(page.getByText(/This lab was not saved/)).toBeVisible();
});
