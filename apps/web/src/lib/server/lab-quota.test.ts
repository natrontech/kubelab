// Runs quota() against Postgres (`make up`; CI starts one): each Week Pass brings its own hours.
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({
	DATABASE_URL: process.env.DATABASE_URL,
	STAFF_EMAIL_DOMAINS: []
}));
vi.mock('#lib/server/marketing.ts', () => ({ weekForSale: () => true, offers: () => ({}) }));
vi.mock('#lib/server/referral.ts', () => ({ settleReferrals: async () => {} }));
vi.mock('#lib/server/billing.ts', () => ({ stripe: null }));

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
const { quota, startEnv, weekRefunded } = up ? await import('./lab.ts') : ({} as never);
const { planUsage } = up ? await import('./finance.ts') : ({} as never);

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);
const ids: string[] = [];

async function learner() {
	const id = randomUUID();
	ids.push(id);
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${id}, 'Quota test', ${`quota-${id}@example.test`}, true, ${ago(60)}, ${ago(60)})`;
	return id;
}
/** A Week Pass row as the checkout event writes it: it ends `end`, bought `bought`. */
const week = (userId: string, end: Date, bought: Date, status = 'paid') =>
	sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end, updated_at)
		VALUES (${`pass_cs_${randomUUID()}`}, ${userId}, 'cus_test', 'week', ${status}, 1, ${end}, ${bought})`;
/** A stopped lab that ran `minutes` from `at`, paid by the plan. */
const lab = (userId: string, at: Date, minutes: number) =>
	sql`INSERT INTO environment (user_id, state, requested_at, ready_at, stopped_at, expires_at, plan_left)
		VALUES (${userId}, 'stopped', ${at}, ${at}, ${new Date(at.getTime() + minutes * 60_000)},
			${new Date(at.getTime() + minutes * 60_000)}, ${minutes})`;

// Not in CI and no local database: nothing to run against.
describe.skipIf(!up && !process.env.CI)('quota for a Week Pass', () => {
	afterAll(async () => {
		await sql`DELETE FROM vm_assignment WHERE user_id IN ${sql(ids)}`;
		await sql`DELETE FROM event WHERE user_id IN ${sql(ids)}`;
		await sql`DELETE FROM "user" WHERE id IN ${sql(ids)}`;
		await sql.end();
	});

	it('gives a second Week Pass its own 15 hours, not what the first one left', async () => {
		const u = await learner();
		// Free minutes long before, then a first pass that used all its hours.
		await lab(u, ago(30), 100);
		await week(u, ago(2), ago(9));
		await lab(u, ago(5), 900);
		// The second pass started when the first ended.
		await week(u, new Date(Date.now() + 5 * DAY), ago(4));
		await lab(u, ago(1), 60);
		const q = await quota(u);
		expect(q.plan.id).toBe('week');
		expect(q.planTotal).toBe(15 * 60);
		expect(q.used).toBe(60);
		expect(q.until?.getTime()).toBeGreaterThan(Date.now() + 4 * DAY);
	});

	it('does not count Free minutes used before the purchase', async () => {
		const u = await learner();
		await lab(u, ago(3), 110);
		await week(u, new Date(Date.now() + 6 * DAY), ago(1));
		const q = await quota(u);
		expect(q.plan.id).toBe('week');
		expect(q.used).toBe(0);
	});

	it('runs on the running pass while the next one waits in the queue', async () => {
		const u = await learner();
		await week(u, new Date(Date.now() + 3 * DAY), ago(4));
		await week(u, new Date(Date.now() + 10 * DAY), ago(1));
		await lab(u, ago(2), 30);
		const q = await quota(u);
		expect(q.plan.id).toBe('week');
		expect(q.used).toBe(30);
		expect(Math.round(((q.until?.getTime() ?? 0) - Date.now()) / DAY)).toBe(3);
	});

	it('refuses a new Week Pass after a refund, but not after a withdrawal', async () => {
		const u = await learner();
		await week(u, ago(1), ago(3), 'refunded');
		expect(await weekRefunded(u)).toBe(true);
		const v = await learner();
		const id = `pass_cs_${randomUUID()}`;
		await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, seats, current_period_end, updated_at)
			VALUES (${id}, ${v}, 'cus_test', 'week', 'refunded', 1, ${ago(1)}, ${ago(3)})`;
		await sql`INSERT INTO event (user_id, name, props) VALUES (${v}, 'withdraw', ${sql.json({ purchase: id })})`;
		expect(await weekRefunded(v)).toBe(false);
	});

	it('ends with a refund: the account is back on Free', async () => {
		const u = await learner();
		await week(u, new Date(Date.now() + 6 * DAY), ago(1), 'refunded');
		const q = await quota(u);
		expect(q.plan.id).toBe('free');
	});

	it('stops a lab at the pass end, unless a queued Week Pass takes over', async () => {
		const u = await learner();
		await week(u, new Date(Date.now() + 30 * 60_000), ago(7));
		const e = await startEnv(u);
		expect(e.planUntil).toBeNull();
		expect(e.planLeft).toBeLessThanOrEqual(30);
		expect(e.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 30 * 60_000);
		await sql`UPDATE environment SET state = 'stopped', stopped_at = now() WHERE id = ${e.id}`;

		const v = await learner();
		const end = new Date(Date.now() + 30 * 60_000);
		await week(v, end, ago(7));
		await week(v, new Date(+end + 7 * DAY), ago(1));
		const f = await startEnv(v);
		expect(f.planUntil?.getTime()).toBe(end.getTime());
		expect(f.expiresAt.getTime()).toBeGreaterThan(Date.now() + 200 * 60_000);
		await sql`UPDATE environment SET state = 'stopped', stopped_at = now() WHERE id = ${f.id}`;
	});

	it('counts lab hours on a running Week Pass under week in the finance usage', async () => {
		const u = await learner();
		await week(u, new Date(Date.now() + 5 * DAY), ago(2));
		const before = (await planUsage()).find((r) => r.plan === 'week');
		await sql`INSERT INTO vm_assignment (user_id, environment_id, vm_id, started_at, ended_at)
			VALUES (${u}, ${randomUUID()}, ${randomUUID()}, ${ago(1)}, ${new Date(+ago(1) + 3_600_000)})`;
		const after = (await planUsage()).find((r) => r.plan === 'week');
		expect(after?.learners).toBe((before?.learners ?? 0) + 1);
		expect(after!.hours - (before?.hours ?? 0)).toBeCloseTo(1);
	});

	it('keeps a lab under week after the Week Pass ended', async () => {
		const u = await learner();
		await week(u, ago(2), ago(9));
		const before = (await planUsage()).find((r) => r.plan === 'week');
		await sql`INSERT INTO vm_assignment (user_id, environment_id, vm_id, started_at, ended_at)
			VALUES (${u}, ${randomUUID()}, ${randomUUID()}, ${ago(4)}, ${new Date(+ago(4) + 3_600_000)})`;
		const after = (await planUsage()).find((r) => r.plan === 'week');
		expect(after?.learners).toBe((before?.learners ?? 0) + 1);
	});
});
