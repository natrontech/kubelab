import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { axe, login, open } from './helpers.ts';

const status = (ago: string, sweep: Record<string, unknown> = {}) => ({
	value: JSON.stringify({
		firewallOk: true,
		paused: false,
		targets: { small: 1 },
		sweep: {
			at: new Date().toISOString(),
			listFailed: false,
			servers: 3,
			orphans: 1,
			deleted: 0,
			missing: 0,
			...sweep
		}
	}),
	ago
});

test('the system page says what is wrong and where the runbook is', async ({ page, request }) => {
	const sql = postgres(process.env.DATABASE_URL!);
	// A dev orchestrator may write its own status at any moment: seed and look again.
	const seeded = async (s: ReturnType<typeof status>, check: () => Promise<void>) =>
		expect(async () => {
			await sql`INSERT INTO setting (key, value, updated_by, updated_at)
				VALUES ('orchestrator_status', ${s.value}, 'e2e', now() - ${s.ago}::interval)
				ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`;
			await page.reload();
			await check();
		}).toPass({ timeout: 20_000 });
	try {
		await login(page, 'admin@example.test', '/admin');
		await page
			.getByRole('navigation', { name: 'Admin' })
			.getByRole('link', { name: 'System' })
			.click();
		await expect(page.getByRole('heading', { name: 'System', level: 1 })).toBeVisible();
		const check = (name: string) =>
			page
				.getByRole('list', { name: 'Checks' })
				.getByRole('listitem')
				.filter({
					has: page.getByRole('heading', { name: new RegExp(`^${name}\\s*\\(`) })
				});

		await test.step('only rows that can change show: OK rows say their state, off rows come last', async () => {
			await seeded(status('0 seconds', { orphans: 0 }), async () => {
				await expect(check('Orchestrator')).toHaveText(
					/^\s*Orchestrator \(OK\)\s*Running\s*$/,
					{
						timeout: 1000
					}
				);
				await expect(check('Servers and rows')).toHaveText(
					/^\s*Servers and rows \(OK\)\s*3, all matched\s*$/
				);
			});
			await expect(check('Web app')).toHaveCount(0);
			await expect(check('Base backup')).toHaveCount(0);
			// Local and CI databases do not archive WAL: that row is off, with no runbook and no text.
			const last = page.getByRole('list', { name: 'Checks' }).getByRole('listitem').last();
			await expect(last).toHaveText(
				/^\s*WAL archiving \(Not checked\)\s*Off in this environment\s*$/
			);
			await expect(last.getByRole('link')).toHaveCount(0);
		});

		await test.step('an orphan the sweeper could not delete is red, with its runbook', async () => {
			await seeded(status('0 seconds'), async () => {
				const row = check('Servers and rows');
				await expect(row.getByRole('heading')).toHaveText('Servers and rows (Problem)', {
					timeout: 1000
				});
				await expect(row).toContainText('1 orphan not deleted');
				await expect(row).toContainText('Look for delete errors in the orchestrator log.');
				await expect(
					row.getByRole('link', { name: 'Runbook: Servers and rows' })
				).toHaveAttribute('href', /docs\/runbooks\/platform\.md#servers-and-rows$/);
				await expect(check('Orchestrator').getByRole('heading')).toHaveText(
					'Orchestrator (OK)'
				);
				await expect(check('Servers and rows').getByRole('heading')).toHaveText(
					'Servers and rows (Problem)'
				);
				await expect(page.getByRole('status').filter({ hasText: 'Not OK:' })).toContainText(
					/Not OK: \d+\s+checks?/
				);
			});
		});

		await test.step('servers the sweeper refused to delete say so, not "delete errors"', async () => {
			await seeded(status('0 seconds', { orphans: 3, deleted: 1, refused: 2 }), async () => {
				const row = check('Servers and rows');
				await expect(row).toContainText('2 orphans not deleted', { timeout: 1000 });
				await expect(row).toContainText('The sweeper left 2 on purpose');
				await expect(row).not.toContainText('delete errors');
			});
		});

		await test.step('a sweep the database stopped does not count as clean', async () => {
			await seeded(status('0 seconds', { orphans: 0, partial: true }), async () => {
				const row = check('Servers and rows');
				await expect(row.getByRole('heading')).toHaveText(
					'Servers and rows (Needs a look)',
					{
						timeout: 1000
					}
				);
				await expect(row).toContainText('Last sweep stopped early');
			});
		});

		await test.step('a stale heartbeat makes the orchestrator red', async () => {
			await seeded(status('10 minutes'), async () => {
				const row = check('Orchestrator');
				await expect(row.getByRole('heading')).toHaveText('Orchestrator (Problem)', {
					timeout: 1000
				});
				await expect(row).toContainText('Last seen 10 min ago');
				await expect(row).toContainText('down or stuck');
			});
		});

		await test.step('an agent reads the same checks as JSON', async () => {
			const r = await page.request.get('/admin/system', {
				headers: { accept: 'application/json' }
			});
			expect(r.headers()['content-type']).toContain('application/json');
			const body = await r.json();
			expect(body.worst).toBe('bad');
			expect(body.checks).toContainEqual(
				expect.objectContaining({
					name: 'Orchestrator',
					level: 'bad',
					runbook: 'orchestrator'
				})
			);
			// Signed out, nothing.
			const anon = await request.get('/admin/system', {
				headers: { accept: 'application/json' },
				maxRedirects: 0
			});
			expect(anon.status()).toBe(303);
		});

		await test.step('the pool decisions are one closed list, with no chart above them', async () => {
			await sql`INSERT INTO pool_log (at, size, action, reason, idle, busy, target, lambda, reserved, min_pool) VALUES
				(now() - interval '3 hours', 'e2e-pool', 'sample', '', 1, 0, 1, 0, 0, 1),
				(now() - interval '2 hours', 'e2e-pool', 'create', 'below_target', 2, 1, 3, 4.1, 0, 1),
				(now() - interval '1 hour', 'e2e-pool', 'delete', 'paid_hour_ending', 4, 0, 3, 4.1, 0, 1)`;
			await page.reload();
			await expect(page.getByText('Warm pool scaling')).toHaveCount(0);
			await expect(page.getByText('How the pool scales')).toHaveCount(0);
			await expect(page.getByRole('img', { name: /^Last 24 hours of the / })).toHaveCount(0);
			const decisions = page.getByRole('list', { name: 'Pool decisions' });
			await expect(decisions).toBeHidden();
			await page.getByText(/^Pool decisions, last 24 hours \(\d+\)$/).click();
			// A dev orchestrator logs its own sizes into the same list.
			await expect(
				decisions.getByRole('listitem').filter({ hasText: 'e2e-pool' })
			).toHaveText([
				/Deleted 1 idle e2e-pool: its paid hour ends and the pool is above target \(4 idle, target 3\)\.$/,
				/Created 1 e2e-pool: 2 idle, target 3 \(expected 4\.1 lab starts per hour at this hour of the week\)\.$/
			]);
			const body = await (
				await page.request.get('/admin/system', { headers: { accept: 'application/json' } })
			).json();
			expect(body.decisions).toContainEqual(
				expect.objectContaining({
					size: 'e2e-pool',
					action: 'create',
					reason: 'below_target'
				})
			);
		});

		await test.step('lab VMs reaped as never ready turn Lab VM boots red, as the orchestrator alert does', async () => {
			await sql`INSERT INTO pool_log (at, size, action, reason, idle, busy, target, lambda, reserved, min_pool) VALUES
				(now(), 'e2e-boot', 'delete', 'boot_failed', 0, 0, 1, 0, 0, 1),
				(now(), 'e2e-boot', 'delete', 'rebuild_failed', 0, 0, 1, 0, 0, 1)`;
			await page.reload();
			const row = check('Lab VM boots');
			await expect(row.getByRole('heading')).toHaveText('Lab VM boots (Problem)');
			await expect(row).toContainText('2 VMs never ready in 30 min');
			await expect(row.getByRole('link', { name: 'Runbook: Lab VM boots' })).toHaveAttribute(
				'href',
				/#lab-alerts$/
			);
			// Every other admin page says what is red; System lists it itself.
			await open(page, '/admin/users');
			await expect(page.getByRole('status').filter({ hasText: 'Red checks:' })).toContainText(
				'Lab VM boots'
			);
			await expect(page.getByRole('link', { name: 'Open System' })).toHaveAttribute(
				'href',
				'/admin/system'
			);
			await sql`DELETE FROM pool_log WHERE size = 'e2e-boot'`;
		});

		await test.step('the page is accessible and fits a phone', async () => {
			await axe(page, '/admin/system');
			await page.setViewportSize({ width: 390, height: 800 });
			await open(page, '/admin/system');
			await expect
				.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
				.toBe(390);
		});
	} finally {
		await sql`DELETE FROM setting WHERE key = 'orchestrator_status' AND updated_by = 'e2e'`;
		await sql`DELETE FROM pool_log WHERE size IN ('e2e-pool', 'e2e-boot')`;
		await sql.end();
	}
});
