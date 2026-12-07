import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login, open } from './helpers.ts';

// scripts/seed.ts
const ADMIN = 'admin@example.test';
const LEARNER = 'learner@example.test';
const EX = 'kubernetes-basics/first-steps/run-pod';

/**
 * A running lab on a VM that exists only in the database. Its VM looks alive and paid,
 * so an orchestrator on the same database leaves it alone for the few seconds it lives.
 */
async function fakeLab(sql: postgres.Sql, email: string, size = 'medium') {
	const [u] = await sql`SELECT id FROM "user" WHERE email = ${email}`;
	const vm = randomUUID();
	const env = randomUUID();
	const ip = `2001:db8:${Math.floor(Math.random() * 0xffff).toString(16)}:1::/64`;
	await sql`UPDATE environment SET state = 'stopped', stopped_at = now()
		WHERE user_id = ${u.id} AND state IN ('requested', 'provisioning', 'ready', 'stopping')`;
	await sql`INSERT INTO vm (id, provider, size, state, env_id, ip, boot_key_hash, paid_until, ready_at, last_seen_at)
		VALUES (${vm}, 'e2e', ${size}, 'ready', ${env}, ${ip}, 'x', now() + interval '2 hours', now(), now())`;
	await sql`INSERT INTO environment (id, user_id, size, state, vm_id, ready_at, expires_at, last_activity_at)
		VALUES (${env}, ${u.id}, ${size}, 'ready', ${vm}, now() - interval '20 minutes',
			now() + interval '100 minutes', now() - interval '1 minute')`;
	await sql`INSERT INTO event (user_id, name, props) VALUES (${u.id}, 'exercise_start', ${sql.json({ exercise: EX })})`;
	await sql`INSERT INTO check_run (user_id, env_id, exercise_id, passed, total, results)
		VALUES (${u.id}, ${env}, ${EX}, 1, 2, '[]'), (${u.id}, ${env}, ${EX}, 2, 2, '[]')`;
	return {
		vm,
		env,
		ip,
		async drop() {
			await sql`DELETE FROM check_run WHERE env_id = ${env}`;
			await sql`DELETE FROM environment WHERE id = ${env}`;
			await sql`DELETE FROM vm WHERE id = ${vm}`;
		}
	};
}

test('the fleet shows who runs which lab, as a page and as JSON', async ({ page, request }) => {
	const sql = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
	const lab = await fakeLab(sql, LEARNER);
	try {
		await login(page, ADMIN, '/admin/fleet');
		const labs = page.getByRole('region', { name: 'Running labs' });
		const row = labs.getByRole('row').filter({ hasText: lab.vm.slice(0, 8) });

		await test.step('a row names the learner, the machine and the exercise', async () => {
			await expect(row.getByRole('link', { name: 'Grace Hopper' })).toHaveAttribute(
				'href',
				/^\/admin\/users\/.+/
			);
			await expect(row).toContainText(lab.ip);
			await expect(row).toContainText('Run a Pod with kubectl run');
			await expect(row).toContainText('Kubernetes basics');
			await expect(row).toContainText('Running');
			await expect(row.getByRole('cell').last()).toHaveText('2');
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
			await expect(row.getByRole('cell').last()).toHaveText('3', { timeout: 15_000 });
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
				checks: 3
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
