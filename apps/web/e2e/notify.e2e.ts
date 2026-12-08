import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers.ts';

// Browser notifications. Notification and the tab's visibility are stubbed: a headless
// browser shows no prompt and never hides a tab. The lab is faked: CI has no lab plane.
const EX = '/app/learn/kubernetes-basics/first-steps/run-pod';

type Stub = { shown: { title: string; body?: string }[]; hidden: boolean };

function stubNotifications(page: Page, answer: NotificationPermission) {
	return page.addInitScript((answer) => {
		const stub: Stub = { shown: [], hidden: false };
		Object.assign(window, { stub });
		class FakeNotification {
			static permission: NotificationPermission = 'default';
			static async requestPermission() {
				return (FakeNotification.permission = answer);
			}
			onclick: (() => void) | null = null;
			constructor(title: string, o?: NotificationOptions) {
				stub.shown.push({ title, body: o?.body });
			}
			close() {}
		}
		Object.assign(window, { Notification: FakeNotification });
		Object.defineProperty(document, 'visibilityState', {
			get: () => (stub.hidden ? 'hidden' : 'visible')
		});
	}, answer);
}

const shown = (page: Page) =>
	page.evaluate(() => (window as unknown as { stub: Stub }).stub.shown.map((n) => n.title));

async function fakeLab(page: Page) {
	let state = 'provisioning';
	await page.route('**/api/env', (r) => {
		const now = new Date().toISOString();
		return r.fulfill({
			json: {
				env: {
					id: 'e2e-env',
					state,
					size: 'small',
					expiresAt: new Date(Date.now() + 3600_000).toISOString(),
					requestedAt: now,
					readyAt: state === 'ready' ? now : null,
					idleMinutes: 30,
					lastActivityAt: now,
					queue: 0,
					responding: true
				},
				lastError: null,
				stopReason: null,
				saved: true,
				terminal: state === 'ready' ? { url: 'ws://localhost/e2e-term', token: 't' } : null,
				plan: {
					id: 'pro',
					name: 'Pro',
					minutesTotal: 6000,
					minutesUsed: 0,
					sizes: ['small']
				},
				now: Date.now()
			}
		});
	});
	await page.route('**/api/exercise/**', (r) => r.fulfill({ json: {} }));
	await page.routeWebSocket(/e2e-term/, (ws) => ws.send('kubelab:~# '));
	return { ready: () => (state = 'ready') };
}

test('Notify me on the boot screen, then a hidden tab hears that the lab is ready', async ({
	page
}) => {
	await stubNotifications(page, 'granted');
	const lab = await fakeLab(page);
	await login(page, 'learner@example.test', EX);
	await expect(page.getByText('Booting your lab')).toBeVisible();
	await page.getByRole('button', { name: 'Notify me when my lab is ready' }).click();
	const on = page.getByText(/^Notifications are on/);
	await expect(on).toBeFocused();
	expect(await page.evaluate(() => localStorage.getItem('kubelab:notify'))).toBe('on');

	await page.evaluate(() => ((window as unknown as { stub: Stub }).stub.hidden = true));
	lab.ready();
	await expect.poll(() => shown(page)).toEqual(['Your lab is ready']);
	// The page says it too, for when the learner looks.
	await expect(page.getByText('Your lab is ready. Run a Pod with kubectl run')).toBeAttached();
});

test('Settings: a blocked browser says how to allow notifications', async ({ page }) => {
	await stubNotifications(page, 'denied');
	await login(page, 'learner@example.test', '/app/settings/notifications');
	await page.getByRole('button', { name: 'Turn on notifications' }).click();
	await expect(page.getByText(/are blocked for KubeLab/)).toBeFocused();
	await expect(page.getByText(/site settings/)).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('kubelab:notify'))).toBeNull();
});

test('an admin tab hears once when a system check turns red', async ({ page }) => {
	await stubNotifications(page, 'granted');
	// Opted in earlier.
	await page.addInitScript(() => {
		Object.assign(Notification, { permission: 'granted' });
		localStorage.setItem('kubelab:notify', 'on');
	});
	await page.clock.install();
	let level = 'ok';
	let polls = 0;
	await page.route('**/admin/system', (r) =>
		r.request().headers().accept?.includes('application/json') && ++polls
			? r.fulfill({
					json: {
						checks: [
							{
								name: 'Web app',
								level: 'ok',
								value: 'Serving this page',
								runbook: 'web-app'
							},
							{ name: 'Gateway', level, value: 'Not reachable', runbook: 'gateway' }
						]
					}
				})
			: r.fallback()
	);
	// Overview and System list red checks themselves; the banner shows on every other page.
	await login(page, 'admin@example.test', '/admin/users');
	await page.evaluate(() => ((window as unknown as { stub: Stub }).stub.hidden = true));
	const banner = page.getByRole('status').filter({ hasText: 'Red check' });
	await expect(banner).toBeHidden();

	level = 'bad';
	await page.clock.runFor(31_000);
	await expect(banner).toContainText('Red check: Gateway.');
	await expect.poll(() => shown(page)).toEqual(['System check red: Gateway']);
	// Still red half a minute later: no second notification.
	await page.clock.runFor(31_000);
	await expect.poll(() => polls).toBe(3);
	expect(await shown(page)).toEqual(['System check red: Gateway']);
});
