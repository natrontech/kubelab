import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login, open } from './helpers.ts';

// scripts/seed.ts
const ADMIN = 'admin@example.test';
const EX = 'kubernetes-basics/first-steps/run-pod';

/**
 * A running lab of a new account, on a VM that exists only in the database. Its VM looks
 * alive and paid, so an orchestrator on the same database leaves it alone while it lives.
 */
async function fakeLab(sql: postgres.Sql, size = 'medium') {
	const id = `e2e-fleet-${randomUUID().slice(0, 8)}`;
	const name = `Fleet ${id.slice(-8)}`;
	const [u] =
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, ${name}, ${`${id}@example.test`}, true, now(), now()) RETURNING id`;
	const vm = randomUUID();
	const env = randomUUID();
	const ip = `2001:db8:${Math.floor(Math.random() * 0xffff).toString(16)}:1::/64`;
	await sql`INSERT INTO vm (id, provider, size, state, env_id, ip, boot_key_hash, paid_until, ready_at, last_seen_at)
		VALUES (${vm}, 'e2e', ${size}, 'ready', ${env}, ${ip}, 'x', now() + interval '2 hours', now(), now())`;
	await sql`INSERT INTO environment (id, user_id, size, state, vm_id, ready_at, expires_at, last_activity_at)
		VALUES (${env}, ${u.id}, ${size}, 'ready', ${vm}, now() - interval '20 minutes',
			now() + interval '100 minutes', now() - interval '1 minute')`;
	await sql`INSERT INTO event (user_id, name, props) VALUES (${u.id}, 'exercise_start', ${sql.json({ exercise: EX })})`;
	await sql`INSERT INTO check_run (user_id, env_id, exercise_id, passed, total, results)
		VALUES (${u.id}, ${env}, ${EX}, 1, 2, '[]'), (${u.id}, ${env}, ${EX}, 2, 2, '[]')`;
	return {
		user: u.id as string,
		name,
		vm,
		env,
		ip,
		async drop() {
			await sql`DELETE FROM lab_flag WHERE user_id = ${u.id}`;
			await sql`DELETE FROM vm WHERE id = ${vm}`;
			await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		}
	};
}

test('the fleet shows who runs which lab, as a page and as JSON', async ({ page, request }) => {
	const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
	const lab = await fakeLab(sql);
	try {
		await login(page, ADMIN, '/admin/fleet');
		const labs = page.getByRole('region', { name: 'Running labs' });
		const row = labs.getByRole('row').filter({ hasText: lab.vm.slice(0, 8) });

		await test.step('a row names the learner, the machine and the exercise', async () => {
			await expect(row.getByRole('link', { name: lab.name })).toHaveAttribute(
				'href',
				/^\/admin\/users\/.+/
			);
			await expect(row).toContainText(lab.ip);
			await expect(row).toContainText('Run a Pod with kubectl run');
			await expect(row).toContainText('Kubernetes basics');
			await expect(row).toContainText('Running');
			await expect(row.getByRole('cell').nth(-3)).toHaveText('2');
		});

		await test.step('the size filter hides other sizes and stays in the URL', async () => {
			await labs.getByLabel('Size').selectOption('large');
			await expect(page).toHaveURL(/size=large/);
			await expect(row).toHaveCount(0);
			await labs.getByLabel('Size').selectOption('medium');
			await expect(row).toHaveCount(1);
		});

		await test.step('the table refreshes on its own', async () => {
			await sql`INSERT INTO check_run (user_id, env_id, exercise_id, passed, total, results)
				SELECT user_id, env_id, exercise_id, 2, 2, '[]' FROM check_run WHERE env_id = ${lab.env} LIMIT 1`;
			await expect(row.getByRole('cell').nth(-3)).toHaveText('3', { timeout: 15_000 });
		});

		await test.step('traffic counted for this lab shows, a count from before it does not', async () => {
			const cell = row.getByRole('cell').nth(-2);
			await expect(cell).toHaveText('Not counted');
			const t = {
				at: Date.now(),
				out: 1_200_000,
				in: 34_000_000,
				requests: 40,
				proxyDenied: 1
			};
			const counts = { ...t, internal: 0, dnsRefused: 2, destinations: 5, refusedNames: 3 };
			// What the orchestrator wrote for the learner before, on the same machine.
			await sql`UPDATE vm SET traffic = ${sql.json({ ...counts, env: randomUUID() })} WHERE id = ${lab.vm}`;
			await page.reload();
			await expect(cell).toHaveText('Not counted');
			await sql`UPDATE vm SET traffic = ${sql.json({ ...counts, env: lab.env })} WHERE id = ${lab.vm}`;
			await expect(cell).toContainText(/1\.2 MB out\s*34 MB in/, { timeout: 15_000 });
			await expect(cell).toContainText('2 lookups and 1 connect blocked');
		});

		await test.step('the JSON has the same lab, for admins only', async () => {
			const r = await page.request.get('/admin/fleet/labs.json?size=medium');
			expect(r.ok()).toBe(true);
			const body = await r.json();
			const l = body.labs.find((x: { env: string }) => x.env === lab.env);
			expect(l).toMatchObject({
				size: 'medium',
				state: 'ready',
				vm: { id: lab.vm, ip: lab.ip },
				exercise: { id: EX },
				checks: 3,
				traffic: { out: 1_200_000, dnsRefused: 2, proxyDenied: 1 }
			});
			// hooks.server.ts sends a visitor without a session to sign in.
			const anon = await request.get('/admin/fleet/labs.json', { maxRedirects: 0 });
			expect(anon.status()).toBe(303);
		});
	} finally {
		await lab.drop();
		await sql.end();
	}
});

test('an admin quarantines a machine and stops a lab, from the page and as JSON', async ({
	page,
	browser
}) => {
	const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
	const lab = await fakeLab(sql);
	const other = await fakeLab(sql, 'small');
	try {
		await login(page, ADMIN, '/admin/fleet');
		const row = page.getByRole('row').filter({ hasText: lab.vm.slice(0, 8) });

		await test.step('quarantine asks first, then stops the lab and marks its machine', async () => {
			await row.getByRole('button', { name: /^Actions for / }).click();
			await page.getByRole('menuitem', { name: 'Quarantine machine' }).click();
			const dialog = page.getByRole('dialog');
			await expect(dialog).toContainText('deleted after 24 h');
			await dialog.getByRole('button', { name: 'Quarantine' }).click();
			await expect(
				page.getByRole('status').filter({ hasText: 'Machine quarantined for 24 h' })
			).toBeVisible();
			const [e] = await sql`SELECT e.error, e.persist,
				extract(epoch from v.quarantine_until - now()) / 3600 AS hours
				FROM environment e JOIN vm v ON v.id = ${lab.vm} WHERE e.id = ${lab.env}`;
			expect(e.error).toBe('quarantined');
			expect(e.persist).toBe(false);
			expect(Number(e.hours)).toBeGreaterThan(23.9);
			const [a] = await sql`SELECT props FROM event WHERE name = 'admin_quarantine_vm'
				AND props->>'vm' = ${lab.vm}`;
			expect(a.props).toMatchObject({ user: lab.user, env: lab.env, hours: 24 });
		});

		await test.step('the quarantine list shows when the machine goes, and deletes it early', async () => {
			// What the orchestrator does once the archive ran.
			await sql`UPDATE vm SET state = 'quarantined', env_id = ${lab.env} WHERE id = ${lab.vm}`;
			await page.reload();
			const item = page
				.getByRole('region', { name: 'Quarantine' })
				.getByRole('listitem')
				.filter({ hasText: lab.vm.slice(0, 8) });
			await expect(item).toContainText(lab.name);
			await expect(item).toContainText(/Deletes \d/);

			// The learner cannot start a new lab, with full egress, while the machine is held.
			await sql`UPDATE environment SET state = 'stopped' WHERE id = ${lab.env}`;
			const learner = await browser.newContext();
			const lp = await learner.newPage();
			await login(lp, `${lab.user}@example.test`, '/');
			const start = await lp.request.post('/api/env', {
				data: { size: 'small' },
				headers: { origin: new URL(lp.url()).origin }
			});
			expect(start.status()).toBe(409);
			expect((await start.json()).message).toContain('on hold');
			// Deleting the account would take the evidence with it.
			await open(lp, '/app/settings/account');
			await lp.getByLabel(/to confirm/).fill(`${lab.user}@example.test`);
			await lp.getByRole('button', { name: 'Delete my account' }).click();
			await expect(lp.getByRole('alert')).toHaveText(
				'Your account is on hold. Write to support@kubelab.ch.'
			);
			await learner.close();

			await item.getByRole('button', { name: 'Delete now' }).click();
			await page.getByRole('dialog').getByRole('button', { name: 'Delete now' }).click();
			await expect(
				page.getByRole('status').filter({ hasText: 'deleted within seconds' })
			).toBeVisible();
			const [v] =
				await sql`SELECT quarantine_until <= now() AS due FROM vm WHERE id = ${lab.vm}`;
			expect(v.due).toBe(true);
		});

		await test.step('the JSON actions need "confirm": true', async () => {
			const post = (data: object) => page.request.post('/admin/fleet/actions.json', { data });
			const ask = await post({ action: 'stop', user: other.user });
			expect(ask.status()).toBe(409);
			expect((await ask.json()).confirm).toContain('"confirm": true');
			const [before] = await sql`SELECT state FROM environment WHERE id = ${other.env}`;
			expect(before.state).toBe('ready');
			const done = await post({ action: 'stop', user: other.user, confirm: true });
			expect(done.ok()).toBe(true);
			const [after] = await sql`SELECT state FROM environment WHERE id = ${other.env}`;
			expect(['stopping', 'stopped']).toContain(after.state);
			const form = await page.request.post('/admin/fleet/actions.json', {
				form: { action: 'stop', user: other.user, confirm: 'true' }
			});
			expect(form.status()).toBe(415);
		});
	} finally {
		await lab.drop();
		await other.drop();
		await sql.end();
	}
});

test('rules flag a lab on the fleet, the user page and in JSON, and an admin dismisses it', async ({
	page
}) => {
	const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
	const lab = await fakeLab(sql);
	const calm = await fakeLab(sql, 'small');
	try {
		// What the orchestrator's rules write (services/lab/internal/orchestrator/traffic.go).
		const [f] =
			await sql`INSERT INTO lab_flag (user_id, environment_id, vm_id, ip, rule, severity, evidence, names, n)
			VALUES (${lab.user}, ${lab.env}, ${lab.vm}, ${lab.ip}, 'internal_target', 'high',
				'2 proxy requests to an IP address or internal name in the last 15 minutes.',
				${['10.43.0.1', '<b>x</b>']}, 2)
			RETURNING id`;
		await login(page, ADMIN, '/admin/fleet');
		const labs = page.getByRole('region', { name: 'Running labs' });
		const row = labs.getByRole('row').filter({ hasText: lab.vm.slice(0, 8) });
		const calmRow = labs.getByRole('row').filter({ hasText: calm.vm.slice(0, 8) });
		const item = page
			.getByRole('region', { name: 'Flags' })
			.getByRole('listitem')
			.filter({ hasText: lab.name });

		await test.step('the row and the flag list show the flag with its evidence', async () => {
			await expect(
				row.getByRole('link', { name: 'High flag: Internal targets' })
			).toBeVisible();
			await expect(item).toContainText('High');
			await expect(item).toContainText('2 proxy requests to an IP address');
			// Learner text, shown as text.
			await expect(item.getByRole('code')).toHaveText(['10.43.0.1', '<b>x</b>']);
		});

		await test.step('"Flagged only" hides labs without flags and stays in the URL', async () => {
			await expect(calmRow).toHaveCount(1);
			await labs.getByLabel('Flagged only').check();
			await expect(page).toHaveURL(/flagged=1/);
			await expect(calmRow).toHaveCount(0);
			await expect(row).toHaveCount(1);
		});

		await test.step('the JSON and the user page show it too', async () => {
			const body = await (await page.request.get('/admin/fleet/labs.json?flagged=1')).json();
			const envs = body.labs.map((l: { env: string }) => l.env);
			expect(envs).toContain(lab.env);
			expect(envs).not.toContain(calm.env);
			const flag = body.flags.find((x: { id: string }) => x.id === f.id);
			expect(flag).toMatchObject({
				rule: 'internal_target',
				severity: 'high',
				user: { id: lab.user }
			});
			expect(flag.names).toBeUndefined(); // no learner text for agents
			await open(page, `/admin/users/${lab.user}`);
			await expect(page.getByRole('region', { name: 'Flags' })).toContainText(
				'Internal targets'
			);
		});

		await test.step('an admin dismisses it, with an audit row', async () => {
			await open(page, '/admin/fleet');
			await item.getByRole('button', { name: /^Dismiss the flag/ }).click();
			await page.getByRole('dialog').getByRole('button', { name: 'Dismiss' }).click();
			await expect(
				page.getByRole('status').filter({ hasText: 'Flag dismissed' })
			).toBeVisible();
			await expect(item).toHaveCount(0);
			await expect(row.getByRole('link', { name: /flag:/ })).toHaveCount(0);
			const [a] =
				await sql`SELECT props FROM event WHERE name = 'admin_dismiss_flag' AND props->>'flag' = ${f.id}`;
			expect(a.props).toMatchObject({ user: lab.user, rule: 'internal_target' });
			const again = await page.request.post('/admin/fleet/actions.json', {
				data: { action: 'dismiss_flag', flag: f.id, confirm: true }
			});
			expect(again.status()).toBe(400);
		});
	} finally {
		await lab.drop();
		await calm.drop();
		await sql.end();
	}
});
