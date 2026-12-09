// Runs the admin checks against Postgres (`make up`; CI starts one). The checks use one
// connection, on which temporary tables hide environment, vm, pool_log and setting: they see
// only the rows of this file, and the real tables stay untouched.
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const sql = postgres(process.env.DATABASE_URL ?? 'postgres://unset', {
	onnotice: () => {},
	max: 1
});
const up =
	!!process.env.DATABASE_URL &&
	(await sql`select 1`.then(
		() => true,
		() => false
	));
vi.doMock('$app/env/private', () => ({
	LAB_GATEWAY_API: 'http://gateway.invalid',
	LAB_INTERNAL_TOKEN: 'test',
	LAB_MAX_VMS: 4
}));
vi.doMock('#lib/server/db/index.ts', () => ({ db: drizzle(sql) }));
const { attention } = up ? await import('./attention.ts') : ({} as never);
const { systemChecks } = up ? await import('./system.ts') : ({} as never);
const { pulse } = up ? await import('./admin.ts') : ({} as never);

/** Replaces the labs: one failed start and one lab that got ready, each so many minutes ago. */
async function labs(failed: number, ready: number) {
	await sql`truncate environment`;
	await sql`insert into environment (user_id, state, expires_at, error, ready_at, updated_at) values
		('a', 'failed', now(), 'no capacity', null, now() - make_interval(mins => ${failed})),
		('b', 'stopped', now(), null, now() - make_interval(mins => ${ready}), now())`;
}
const row = async () => (await systemChecks()).find((c) => c.name === 'Failed lab starts');
const flagged = async () => {
	const a = await attention();
	return {
		strip: a.issues.some((i) => i.title === 'Failed lab starts'),
		fleet: a.badges['/admin/fleet'].n,
		system: a.badges['/admin/system'].n
	};
};

// Not in CI and no local database: nothing to run against.
const run = up || !!process.env.CI;
// Without these rows: no orchestrator status and no gateway, so System has two red checks.
let base: number;
beforeAll(async () => {
	if (!run) return;
	vi.stubGlobal('fetch', () => Promise.reject(new Error('no gateway in this test')));
	for (const t of ['environment', 'vm', 'pool_log', 'setting'])
		await sql`create temp table ${sql(t)} (like public.${sql(t)} including defaults)`;
	base = (await flagged()).system;
});
afterAll(async () => {
	vi.unstubAllGlobals();
	await sql.end();
});

describe.skipIf(!run)('failed lab starts', () => {
	it('is history once a lab got ready after the last one: no warning, no badge', async () => {
		await labs(9 * 60, 8 * 60);
		// An OK row says its state and nothing else.
		expect(await row()).toEqual({
			name: 'Failed lab starts',
			level: 'ok',
			value: 'None for 9 h',
			runbook: 'failed-lab-starts'
		});
		expect(await flagged()).toEqual({ strip: false, fleet: 0, system: base });
		expect(await pulse()).toMatchObject({ failed24: 1, failedCurrent: false });
	});

	it('warns for an hour, whatever started since', async () => {
		await labs(10, 5);
		expect(await row()).toMatchObject({
			level: 'warn',
			value: '1 in 24 hours, the last 10 min ago',
			detail: 'These learners got no lab: Fleet lists the errors.',
			more: { href: '/admin/fleet' }
		});
		expect(await flagged()).toEqual({ strip: true, fleet: 1, system: base + 1 });
		expect(await pulse()).toMatchObject({ failed24: 1, failedCurrent: true });
	});

	it('keeps warning after the hour while no lab got ready since', async () => {
		await labs(9 * 60, 10 * 60);
		expect(await row()).toMatchObject({
			level: 'warn',
			value: '1 in 24 hours, the last 9 h ago',
			detail: 'No lab has started since: Fleet lists the errors.'
		});
		expect(await flagged()).toEqual({ strip: true, fleet: 1, system: base + 1 });
	});

	it('says nothing after 24 hours', async () => {
		await labs(25 * 60, 26 * 60);
		expect(await row()).toEqual({
			name: 'Failed lab starts',
			level: 'ok',
			value: 'None in 24 hours',
			runbook: 'failed-lab-starts'
		});
		expect(await pulse()).toMatchObject({ failed24: 0, failedCurrent: false });
	});
});

describe.skipIf(!run)('warm pool', () => {
	it('warns only while nothing starts to refill it', async () => {
		await sql`insert into setting (key, value) values ('orchestrator_status',
			${JSON.stringify({ firewallOk: true, paused: false, targets: { small: 2 }, sweep: null })})`;
		await sql`insert into vm (provider, size, state, boot_key_hash, paid_until) values
			('test', 'small', 'ready', '', now()), ('test', 'small', 'booting', '', now())`;
		const pool = async () => (await systemChecks()).find((c) => c.name === 'Warm pool');
		// A learner claimed one warm VM, and the orchestrator already boots the next.
		expect(await pool()).toEqual({
			name: 'Warm pool',
			level: 'ok',
			value: 'small 1 of 2',
			runbook: 'warm-pool',
			more: { href: '/admin/fleet', label: 'Open Fleet' }
		});
		const quiet = (await flagged()).system;
		// Nothing boots: the fill stopped.
		await sql`delete from vm where state = 'booting'`;
		expect(await pool()).toMatchObject({ level: 'warn', value: 'small 1 of 2' });
		expect((await flagged()).system).toBe(quiet + 1);
		await sql`truncate vm`;
		await sql`delete from setting`;
	});
});
