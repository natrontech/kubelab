import { expect, test } from '@playwright/test';
import { login, open } from './helpers.ts';

// The lab file editor: a file path in the task opens the file, an edit and
// Ctrl+S save it. The lab is faked like in resilience.e2e.ts, so CI needs no
// lab plane; the agent side has Go tests (services/lab/internal/agent/fs_test.go).
const EX = '/app/learn/kubernetes-basics/introduction/get-kubectl-version';
const FILE = '/root/exercise/kubectl_client_version.txt';
// Its task names a folder: `~/exercise/linux-basics`.
const FOLDER_EX = '/app/learn/linux-basics/linux-basics/shell-commands';
const tree: Record<string, { name: string; dir: boolean; size: number }[]> = {
	'/root': [{ name: 'exercise', dir: true, size: 0 }],
	'/root/exercise': [
		{ name: 'linux-basics', dir: true, size: 0 },
		{ name: 'kubectl_client_version.txt', dir: false, size: 3 }
	],
	'/root/exercise/linux-basics': [{ name: 'hello.txt', dir: false, size: 14 }]
};

test('a file path in the task opens in the editor and saves', async ({ page }) => {
	const disk = new Map([[FILE, { text: 'v0\n', version: '1' }]]);
	const saves: { path: string; version: string; body: string }[] = [];
	await page.route('**/api/env', (r) => {
		const now = new Date().toISOString();
		return r.fulfill({
			json: {
				env: {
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
				terminal: { url: 'ws://localhost/e2e-term', token: 't' },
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
	await page.route('**/api/exercise/**', (r) => r.fulfill({ json: {} }));
	await page.routeWebSocket(/e2e-term/, (ws) => ws.send('kubelab:~# '));
	await page.route(/\/api\/env\/files\?/, async (r) => {
		const q = new URL(r.request().url()).searchParams;
		const path = q.get('path')!.replace(/^~/, '/root');
		if (r.request().method() === 'PUT') {
			const body = r.request().postData() ?? '';
			saves.push({ path, version: q.get('version')!, body });
			const v = String(Number(disk.get(path)?.version ?? 0) + 1);
			disk.set(path, { text: body, version: v });
			return r.fulfill({ json: { version: v } });
		}
		if (q.get('op') === 'list')
			return r.fulfill({
				json: { listing: { path, truncated: false, entries: tree[path] } }
			});
		// The agent's answer to reading a folder (services/lab/internal/agent/fs.go).
		if (tree[path]) return r.fulfill({ status: 400, json: { message: 'not a regular file' } });
		const f = disk.get(path);
		return f
			? r.fulfill({ json: { content: f.text, version: f.version } })
			: r.fulfill({ status: 404, json: { error: 'no such file or directory' } });
	});

	await page.setViewportSize({ width: 1440, height: 900 });
	await login(page, 'learner@example.test');
	await open(page, EX);

	await page.getByRole('button', { name: '~/exercise/kubectl_client_version.txt' }).click();
	const tab = page.getByRole('tab', { name: 'kubectl_client_version.txt' });
	await expect(tab).toHaveAttribute('aria-selected', 'true');
	const editor = page.getByRole('textbox', { name: `Edit ${FILE}` });
	await expect(editor).toHaveText('v0');

	await editor.click();
	await page.keyboard.press('ControlOrMeta+End');
	await page.keyboard.type('v1.33.0');
	await expect(tab).toContainText('(unsaved)');
	await page.keyboard.press('ControlOrMeta+s');

	await expect.poll(() => saves.length).toBe(1);
	expect(saves[0]).toEqual({ path: FILE, version: '1', body: 'v0\nv1.33.0' });
	await expect(tab).not.toContainText('(unsaved)');
	await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toHaveText(
		'Saved kubectl_client_version.txt'
	);

	// The editor/terminal handle moves with the keyboard.
	const handle = page.getByRole('separator', { name: 'Resize editor and terminal' });
	const before = Number(await handle.getAttribute('aria-valuenow'));
	await handle.focus();
	await page.keyboard.press('ArrowDown');
	await expect(handle).toHaveAttribute('aria-valuenow', String(before + 16));

	// The Layout menu moves the editor below the terminal; the handle then
	// grows the editor with ArrowUp, and the choice survives a reload.
	await page.getByRole('button', { name: 'Layout' }).click();
	await page.getByLabel('Below the terminal').check();
	await page.keyboard.press('Escape');
	const below = Number(await handle.getAttribute('aria-valuenow'));
	await handle.focus();
	await page.keyboard.press('ArrowUp');
	await expect(handle).toHaveAttribute('aria-valuenow', String(below + 16));
	expect(await page.evaluate(() => localStorage.getItem('kubelab:layout'))).toContain('bottom');

	// The tree lists home and opens the same file into the same tab.
	await page.getByRole('button', { name: 'exercise', exact: true }).click();
	await page.getByRole('button', { name: 'kubectl_client_version.txt', exact: true }).click();
	await expect(page.getByRole('tab')).toHaveCount(1);

	// A folder path in the task opens no tab: the tree opens down to the folder.
	await open(page, FOLDER_EX);
	await page
		.getByRole('button', { name: '~/exercise/linux-basics', exact: true })
		.first()
		.click();
	const files = page.getByRole('navigation', { name: 'Files' });
	const folder = files.getByRole('button', { name: 'linux-basics', exact: true });
	await expect(folder).toBeFocused();
	await expect(folder).toHaveAttribute('aria-expanded', 'true');
	await expect(files.getByRole('button', { name: 'hello.txt', exact: true })).toBeVisible();
	await expect(page.getByRole('tab')).toHaveCount(0);
	await expect(page.locator('#files').getByRole('alert')).toHaveCount(0);
});
