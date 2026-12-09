import { expect, test, type Page } from '@playwright/test';
import { login, open } from './helpers.ts';

// The lab file editor: a file path in the task opens the file, an edit and
// Ctrl+S save it. The lab is faked like in resilience.e2e.ts, so CI needs no
// lab plane; the agent side has Go tests (services/lab/internal/agent/fs_test.go).
const EX = '/app/learn/kubernetes-basics/introduction/get-kubectl-version';
const FILE = '/root/exercise/kubectl_client_version.txt';
// Its task names a folder: `~/exercise/linux-basics`.
const FOLDER_EX = '/app/learn/linux-basics/linux-basics/shell-commands';
// Its task names `/var/log` and `/var/log/2.log`, outside home.
const OUTSIDE_EX = '/app/learn/kubernetes-basics/advanced-scaling/add-sidecar';
const tree: Record<string, { name: string; dir: boolean; size: number }[]> = {
	'/root': [
		{ name: 'exercise', dir: true, size: 0 },
		{ name: 'a.yaml', dir: false, size: 3 },
		{ name: 'b.yaml', dir: false, size: 3 }
	],
	'/root/exercise': [
		{ name: 'linux-basics', dir: true, size: 0 },
		{ name: 'kubectl_client_version.txt', dir: false, size: 3 }
	],
	'/root/exercise/linux-basics': [{ name: 'hello.txt', dir: false, size: 14 }],
	'/var': [{ name: 'log', dir: true, size: 0 }],
	'/var/log': []
};
type Disk = Map<string, { text: string; version: string }>;

/** Fakes a ready lab with `tree` and the files on `disk`. Returns the saves and the reads. */
async function fakeLab(page: Page, disk: Disk) {
	const saves: { path: string; version: string; body: string }[] = [];
	const reads: string[] = [];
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
		reads.push(path);
		// The agent's answer to reading a folder (services/lab/internal/agent/fs.go).
		if (tree[path]) return r.fulfill({ status: 400, json: { message: 'not a regular file' } });
		const f = disk.get(path);
		return f
			? r.fulfill({ json: { content: f.text, version: f.version } })
			: r.fulfill({ status: 404, json: { error: 'no such file or directory' } });
	});
	return { saves, reads };
}

test('a file path in the task opens in the editor and saves', async ({ page }) => {
	const { saves, reads } = await fakeLab(page, new Map([[FILE, { text: 'v0\n', version: '1' }]]));

	await page.setViewportSize({ width: 1440, height: 900 });
	await login(page, 'learner@example.test');
	await open(page, EX);

	await page.getByRole('button', { name: '~/exercise/kubectl_client_version.txt' }).click();
	const tab = page.getByRole('tab', { name: 'kubectl_client_version.txt' });
	await expect(tab).toHaveAttribute('aria-selected', 'true');
	const editor = page.getByRole('textbox', { name: `Edit ${FILE}` });
	await expect(editor).toHaveText('v0');
	// A file costs one request.
	expect(reads).toEqual([FILE]);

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

test('a path outside home that is not a file is copied, not opened', async ({ page, context }) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const disk: Disk = new Map([
		['/root/a.yaml', { text: 'a\n', version: '1' }],
		['/root/b.yaml', { text: 'b\n', version: '1' }]
	]);
	const { reads } = await fakeLab(page, disk);
	await page.setViewportSize({ width: 1440, height: 900 });
	await login(page, 'learner@example.test');
	const files = page.getByRole('navigation', { name: 'Files' });
	const tabs = page.getByRole('tab');
	const a = page.getByRole('tab', { name: 'a.yaml' });
	// Opens two files from the tree, then makes the first one active again.
	const twoTabs = async () => {
		await page.getByRole('button', { name: 'Editor', exact: true }).click();
		await files.getByRole('button', { name: 'a.yaml', exact: true }).click();
		await files.getByRole('button', { name: 'b.yaml', exact: true }).click();
		await a.click();
		await expect(a).toHaveAttribute('aria-selected', 'true');
	};
	const clipboard = () => page.evaluate(() => navigator.clipboard.readText());

	// A folder in home the tree has not listed: the tree shows it, and a.yaml stays active.
	await open(page, FOLDER_EX);
	await twoTabs();
	await page
		.getByRole('button', { name: '~/exercise/linux-basics', exact: true })
		.first()
		.click();
	await expect(files.getByRole('button', { name: 'linux-basics', exact: true })).toBeFocused();
	await expect.soft(tabs).toHaveCount(2);
	await expect.soft(a).toHaveAttribute('aria-selected', 'true');

	// A folder outside home is copied: no tab, and a.yaml stays active.
	await open(page, OUTSIDE_EX);
	await twoTabs();
	// By path: while "Copied" shows, it is part of the link's name.
	const link = (path: string) => page.locator(`article button[data-path="${path}"]`);
	const folder = link('/var/log');
	await folder.click();
	await expect.soft(folder).toHaveAttribute('data-copied', '');
	expect.soft(await clipboard()).toBe('/var/log');
	await expect.soft(tabs).toHaveCount(2);
	await expect.soft(a).toHaveAttribute('aria-selected', 'true');

	// A path outside home that does not exist, like a path in a container, is copied too.
	const missing = link('/var/log/2.log');
	await missing.click();
	await expect.soft(missing).toHaveAttribute('data-copied', '');
	expect.soft(await clipboard()).toBe('/var/log/2.log');
	await expect.soft(tabs).toHaveCount(2);
	await expect.soft(a).toHaveAttribute('aria-selected', 'true');

	// A file outside home opens, with one request.
	disk.set('/var/log/2.log', { text: 'line 1\n', version: '1' });
	reads.length = 0;
	await missing.click();
	await expect(page.getByRole('tab', { name: '2.log' })).toHaveAttribute('aria-selected', 'true');
	await expect(page.getByRole('textbox', { name: 'Edit /var/log/2.log' })).toHaveText('line 1');
	expect(reads).toEqual(['/var/log/2.log']);
});

test('leaving the exercise with unsaved files asks first', async ({ page }) => {
	await fakeLab(page, new Map([[FILE, { text: 'v0\n', version: '1' }]]));
	await page.setViewportSize({ width: 1440, height: 900 });
	await login(page, 'learner@example.test');
	await open(page, EX);
	await page.getByRole('button', { name: '~/exercise/kubectl_client_version.txt' }).click();
	const tab = page.getByRole('tab', { name: 'kubectl_client_version.txt' });
	await page.getByRole('textbox', { name: `Edit ${FILE}` }).click();
	await page.keyboard.type('x');
	await expect(tab).toContainText('(unsaved)');

	const dialog = page.getByRole('dialog', { name: 'Leave without saving?' });
	const course = page.getByRole('link', { name: 'Back to Kubernetes basics' });
	await course.click();
	await expect(dialog).toContainText(
		'kubectl_client_version.txt has changes that are not saved.'
	);
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(page).toHaveURL(EX);
	await expect(tab).toContainText('(unsaved)');

	// The next exercise asks too.
	await page.getByRole('link', { name: 'Next exercise' }).click();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(page).toHaveURL(EX);

	// A saved file does not ask.
	await page.getByRole('textbox', { name: `Edit ${FILE}` }).click();
	await page.keyboard.press('ControlOrMeta+s');
	await expect(tab).not.toContainText('(unsaved)');
	await page.getByRole('link', { name: 'Next exercise' }).click();
	await expect(page).not.toHaveURL(EX);
	await expect(dialog).toBeHidden();

	// Leave leaves.
	await page.getByRole('tab', { name: 'kubectl_client_version.txt' }).click();
	await page.getByRole('textbox', { name: `Edit ${FILE}` }).click();
	await page.keyboard.type('y');
	await expect(tab).toContainText('(unsaved)');
	await course.click();
	await dialog.getByRole('button', { name: 'Leave' }).click();
	await expect(page).toHaveURL('/app/courses/kubernetes-basics');
});
