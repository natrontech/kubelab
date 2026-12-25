// Runs the insights SQL against Postgres (`make up`; CI starts one). Every row lives in a
// random year before 1970, so the demo data and parallel runs never fall in the window.
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env/private', () => ({ DATABASE_URL: process.env.DATABASE_URL }));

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
const { activity, cohorts, exercises, features, funnel, paywalls } = up
	? await import('./insights.ts')
	: ({} as never);

const year = 1900 + Math.floor(Math.random() * 60);
const at = (day: number, hour = 0) => new Date(Date.UTC(year, 0, day, hour));
const from = at(1);
const to = at(29);
const ids: string[] = [];

async function learner(signup: Date, opts: { verified?: boolean; role?: string } = {}) {
	const id = randomUUID();
	ids.push(id);
	await sql`INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at)
		VALUES (${id}, 'Insights test', ${`insights-${id}@example.test`}, ${opts.verified ?? true},
			${opts.role ?? null}, ${signup}, ${signup})`;
	return id;
}
const ev = (userId: string, name: string, when: Date, props = {}) =>
	sql`INSERT INTO event (user_id, name, props, created_at) VALUES (${userId}, ${name}, ${sql.json(props)}, ${when})`;
const lab = (userId: string, when: Date) =>
	sql`INSERT INTO environment (user_id, state, requested_at, expires_at) VALUES (${userId}, 'stopped', ${when}, ${when})`;
const check = (userId: string, when: Date, passed: number, total = 2) =>
	sql`INSERT INTO check_run (user_id, exercise_id, passed, total, results, created_at)
		VALUES (${userId}, 'x/y/z', ${passed}, ${total}, '[]', ${when})`;

// Not in CI and no local database: nothing to run against.
describe.skipIf(!up && !process.env.CI)('insights SQL', () => {
	beforeAll(async () => {
		// a: the whole way to paid, an hour per step. b: a lab, then a failing check.
		// c: never verified. admin: left out. late: signed up after the window.
		const a = await learner(at(2));
		await ev(a, 'email_verified', at(2, 1));
		await lab(a, at(2, 2));
		await check(a, at(2, 3), 1);
		await check(a, at(2, 4), 2);
		await sql`INSERT INTO exercise_progress (user_id, exercise_id, created_at, completed_at)
			VALUES (${a}, 'x/y/z', ${at(2, 4)}, ${at(2, 5)})`;
		await ev(a, 'upgrade', at(2, 6), { plan: 'pro', seats: 1 });
		const b = await learner(at(9));
		await ev(b, 'email_verified', at(9, 2));
		await lab(b, at(10));
		await check(b, at(10, 1), 0);
		const c = await learner(at(9, 5), { verified: false });
		const admin = await learner(at(3), { role: 'admin' });
		const late = await learner(at(30));

		// Activity: a on days 2 and 16, b on day 10. The admin and the paid event do not count.
		await ev(a, 'exercise_start', at(2, 3));
		await ev(a, 'check_run', at(16), { passed: 1, total: 1 });
		await ev(b, 'env_start', at(10));
		await ev(admin, 'env_start', at(10));
		await ev(late, 'upgrade', at(31));

		// Feature use: hints, a practice exam left to run out, a certificate, an invite.
		await ev(a, 'hint_open', at(3), { exercise: 'x/y/z', hint: 0 });
		await ev(a, 'hint_open', at(3, 1), { exercise: 'x/y/z', hint: 1 });
		await ev(b, 'hint_open', at(10), { exercise: 'x/y/z', hint: 0 });
		await ev(admin, 'hint_open', at(10), { exercise: 'x/y/z', hint: 0 });
		const exam = (userId: string, state: string, day: number) =>
			sql`INSERT INTO exam_attempt (user_id, exam_id, seed, state, started_at, deadline_at)
				VALUES (${userId}, 'ckad', 1, ${state}, ${at(day)}, ${at(day, 2)})`;
		await exam(a, 'active', 4);
		await exam(b, 'expired', 11);
		await exam(c, 'finished', 12);
		await sql`INSERT INTO certificate (user_id, course_id, name, created_at)
			VALUES (${a}, 'x', 'A', ${at(5)})`;
		await sql`INSERT INTO certificate (user_id, course_id, name, created_at, revoked_at)
			VALUES (${b}, 'x', 'B', ${at(11)}, ${at(12)})`;
		await sql`INSERT INTO referral (user_id, code, referred_by, created_at) VALUES
			(${a}, ${a.slice(0, 8)}, null, ${at(3)}), (${b}, ${b.slice(0, 8)}, ${a}, ${at(9)})`;

		// Exercises: b started x/y/z on day 10 and left it, c started x/y/w on day 25.
		await sql`INSERT INTO exercise_progress (user_id, exercise_id, created_at) VALUES
			(${b}, 'x/y/z', ${at(10)}), (${c}, 'x/y/w', ${at(25)})`;

		// Paywalls: a met two walls, b one, the admin's view and the late one do not count.
		await ev(a, 'paywall_view', at(4), { wall: 'chapter_end', course: 'x' });
		await ev(a, 'paywall_view', at(5), { wall: 'chapter_end', course: 'x' });
		await ev(a, 'paywall_view', at(5), { wall: 'hours_out', course: null });
		await ev(b, 'paywall_view', at(10), { wall: 'chapter_end', course: 'x' });
		await ev(admin, 'paywall_view', at(10), { wall: 'exam', course: null });
		await ev(late, 'paywall_view', at(30), { wall: 'exam', course: null });
	});
	afterAll(async () => {
		await sql`DELETE FROM event WHERE user_id IN ${sql(ids)}`;
		await sql`DELETE FROM "user" WHERE id IN ${sql(ids)}`;
		await sql.end();
	});

	it('counts each step only for learners who reached every step before it', async () => {
		const f = await funnel(from, to);
		expect(f.n).toEqual([3, 2, 2, 2, 1, 1, 1]);
		// Medians in seconds: sign-up to verified is 1 h for a and 2 h for b.
		expect(f.m.slice(1)).toEqual([5400, (3600 + 22 * 3600) / 2, 3600, 3600, 3600, 3600]);
	});

	it('counts daily, weekly and monthly active learners per UTC day', async () => {
		const days = await activity(from, to);
		expect(days).toHaveLength(28);
		const day = (d: number) => days.find((x) => x.day === at(d).toISOString().slice(0, 10));
		expect(day(2)).toEqual({ day: at(2).toISOString().slice(0, 10), dau: 1, wau: 1, mau: 1 });
		expect(day(10)).toMatchObject({ dau: 1, wau: 1, mau: 2 });
		expect(day(16)).toMatchObject({ dau: 1, wau: 2, mau: 2 });
		expect(day(17)).toMatchObject({ dau: 0, wau: 1, mau: 2 });
	});

	it('groups learners by sign-up week and counts who came back in later weeks', async () => {
		const rows = await cohorts(from, to);
		const wk = (d: Date) => {
			const m = new Date(d);
			m.setUTCDate(m.getUTCDate() - ((m.getUTCDay() + 6) % 7));
			return m.toISOString().slice(0, 10);
		};
		const cells = (d: Date) =>
			rows.filter((r) => r.week === wk(d)).map((r) => [r.size, r.k, r.n]);
		// a: active in its weeks 0 and 2. b and c signed up a week later, only b came back.
		expect(cells(at(2))).toEqual([
			[1, 0, 1],
			[1, 2, 1]
		]);
		expect(cells(at(9))).toEqual([[2, 0, 1]]);
		expect(rows).toHaveLength(3);
	});

	it('counts feature use and the learners behind it', async () => {
		const f = await features(from, to);
		const get = (key: string) => f.find((r) => r.key === key);
		expect(get('hint_open')).toEqual({ key: 'hint_open', uses: 3, learners: 2 });
		expect(get('env_start')).toMatchObject({ uses: 1, learners: 1 });
		// a's attempt is past its deadline and never settled; b's expired; c finished in time.
		expect(get('exam_timeout')).toMatchObject({ uses: 2, learners: 2 });
		expect(get('certificate')).toMatchObject({ uses: 1, learners: 1 });
		expect(get('invite_signup')).toMatchObject({ uses: 1, learners: 1 });
		expect(get('_active')).toMatchObject({ learners: 2 });
	});

	it('counts paywall views by wall and the learners who saw any', async () => {
		expect(await paywalls(from, to)).toEqual({
			walls: [
				{ wall: 'chapter_end', views: 3, learners: 2 },
				{ wall: 'hours_out', views: 1, learners: 1 }
			],
			learners: 2
		});
	});

	it('records one paywall view per learner, wall and day', async () => {
		const { paywall } = await import('./events.ts');
		const u = await learner(at(3));
		// Two tabs at once still give one row: the advisory lock in paywall().
		await Promise.all([paywall(u, 'exam'), paywall(u, 'exam'), paywall(u, 'exam')]);
		await paywall(u, 'exam');
		await paywall(u, 'hours_out');
		const rows =
			await sql`SELECT props FROM event WHERE user_id = ${u} AND name = 'paywall_view'`;
		expect(rows.map((r) => r.props.wall).sort()).toEqual(['exam', 'hours_out']);
		expect(rows[0].props).toHaveProperty('course', null);
	});

	it('counts per exercise who started, finished, left it and how often they checked', async () => {
		const rows = await exercises(from, to);
		expect(rows.toSorted((x, y) => x.exercise.localeCompare(y.exercise))).toEqual([
			{ exercise: 'x/y/w', started: 1, completed: 0, runs: 0, aged: 0, stale: 0 },
			{ exercise: 'x/y/z', started: 2, completed: 1, runs: 3, aged: 2, stale: 1 }
		]);
	});
});
