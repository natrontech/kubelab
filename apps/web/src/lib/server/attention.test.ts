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
describe.skipIf(!up && !process.env.CI)('failed lab starts', () => {
	// Without these rows: no orchestrator status and no gateway, so System has two red checks.
	let base: number;
	beforeAll(async () => {
		vi.stubGlobal('fetch', () => Promise.reject(new Error('no gateway in this test')));
		for (const t of ['environment', 'vm', 'pool_log', 'setting'])
			await sql`create temp table ${sql(t)} (like public.${sql(t)} including defaults)`;
		base = (await flagged()).system;
	});
	afterAll(async () => {
		vi.unstubAllGlobals();
		await sql.end();
	});

	it('is history once a lab got ready after the last one: no warning, no badge', async () => {
		await labs(9 * 60, 8 * 60);
		expect(await row()).toMatchObject({
			level: 'ok',
			value: '1 in the last 24 hours, the last one 9 h ago',
			detail: 'Labs have started since. Fleet lists the errors.',
			more: { href: '/admin/fleet' }
		});
		expect(await flagged()).toEqual({ strip: false, fleet: 0, system: base });
		expect(await pulse()).toMatchObject({ failed24: 1, failedCurrent: false });
	});

	it('warns for an hour, whatever started since', async () => {
		await labs(10, 5);
		expect(await row()).toMatchObject({
			level: 'warn',
			value: '1 in the last 24 hours, the last one 10 min ago',
			detail: 'These learners got no lab. Fleet lists the errors.'
		});
		expect(await flagged()).toEqual({ strip: true, fleet: 1, system: base + 1 });
		expect(await pulse()).toMatchObject({ failed24: 1, failedCurrent: true });
	});

	it('keeps warning after the hour while no lab got ready since', async () => {
		await labs(9 * 60, 10 * 60);
		expect(await row()).toMatchObject({
			level: 'warn',
			value: '1 in the last 24 hours, the last one 9 h ago',
			detail: 'These learners got no lab, and no lab has started since. Fleet lists the errors.'
		});
		expect(await flagged()).toEqual({ strip: true, fleet: 1, system: base + 1 });
	});

	it('says nothing after 24 hours', async () => {
		await labs(25 * 60, 26 * 60);
		expect(await row()).toMatchObject({ level: 'ok', value: 'None in the last 24 hours' });
		expect(await pulse()).toMatchObject({ failed24: 0, failedCurrent: false });
	});
});
