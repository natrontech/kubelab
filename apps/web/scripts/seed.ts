// Demo data for `make demo`. Local databases only; safe to run again.
//
// Accounts (no passwords: sign in with "Email me a code", the code is in Mailpit):
//   admin@example.test     admin. Adds a passkey at the first sign-in, then sees /admin
//                          (ADR 0011)
//   learner@example.test   Pro, 5-day streak, Linux basics done with a certificate,
//                          part of Kubernetes basics done
//   new@example.test       Free, nothing done yet: empty states and first lab
//   teacher@example.test   runs a live workshop (join code DEMO-2026) that learner joined
//   exam@example.test      Exam Pass, no progress: practice exams (e2e/exam.e2e.ts)
//   load-<n>@example.test  Free, nothing done: SEED_LEARNERS=<count> of them for
//                          the load test (loadtest/k6.js, `make load-test`)
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { loadContent } from '../src/lib/server/content.ts';

const url = process.env.DATABASE_URL ?? 'postgres://kubelab:kubelab@127.0.0.1:55433/kubelab';
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
	console.error('seed: refusing to run against a non-local database');
	process.exit(1);
}
const sql = postgres(url, { onnotice: () => {} });
const courses = loadContent(process.env.CONTENT_DIR ?? '../../content');
const course = (id: string) => {
	const c = courses.find((c) => c.id === id);
	if (!c) throw new Error(`course ${id} missing`);
	return c;
};

async function account(email: string, name: string, role: string | null = null) {
	const [u] = await sql<{ id: string }[]>`
		INSERT INTO "user" (id, name, email, email_verified, role, created_at, updated_at)
		VALUES (${randomUUID()}, ${name}, ${email}, true, ${role}, now() - interval '20 days', now())
		ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, role = EXCLUDED.role, email_verified = true
		RETURNING id`;
	// The e2e suite's stand-in passkey (e2e/helpers.ts) would lock a demo admin out.
	await sql`DELETE FROM passkey WHERE user_id = ${u.id} AND name = 'e2e'`;
	// Purchases and exams that tests or Stripe sandbox runs left behind: each demo account
	// starts with only what this script gives it below (new@ really is Free).
	await sql`DELETE FROM subscription WHERE user_id = ${u.id}`;
	await sql`DELETE FROM lab_pack WHERE user_id = ${u.id}`;
	await sql`DELETE FROM exam_attempt WHERE user_id = ${u.id}`;
	return u.id;
}

/** Marks exercises done on consecutive days ending today, with XP like a real learner. */
async function progress(userId: string, ids: string[]) {
	await sql`DELETE FROM xp_event WHERE user_id = ${userId}`;
	for (const [i, id] of ids.entries()) {
		const daysAgo = Math.max(0, 4 - Math.floor((i * 5) / ids.length));
		const at = new Date(Date.now() - daysAgo * 86_400_000);
		const xp = 20 + (i % 3) * 10;
		// Started a few minutes before the solve, with a failed check first on every other one:
		// the exercise stats show a believable run.
		const took = (6 + (i % 4) * 3) * 60_000;
		await sql`INSERT INTO exercise_progress (user_id, exercise_id, checks_passed, checks_total, created_at, completed_at, xp)
			VALUES (${userId}, ${id}, 2, 2, ${new Date(at.getTime() - took)}, ${at}, ${xp})
			ON CONFLICT (user_id, exercise_id) DO UPDATE SET created_at = EXCLUDED.created_at, completed_at = EXCLUDED.completed_at, xp = EXCLUDED.xp`;
		await sql`DELETE FROM check_run WHERE user_id = ${userId} AND exercise_id = ${id}`;
		for (const ok of i % 2 ? [false, true] : [true])
			await sql`INSERT INTO check_run (user_id, exercise_id, passed, total, results, created_at)
				VALUES (${userId}, ${id}, ${ok ? 2 : 1}, 2, '[]', ${ok ? at : new Date(at.getTime() - 60_000)})`;
		await sql`INSERT INTO xp_event (user_id, amount, reason, ref, created_at)
			VALUES (${userId}, ${xp}, 'exercise', ${id}, ${at})`;
	}
}

const admin = await account('admin@example.test', 'Demo Admin', 'admin');
const learner = await account('learner@example.test', 'Grace Hopper');
await account('new@example.test', 'Alan Turing');
const teacher = await account('teacher@example.test', 'Katherine Johnson');
const examTaker = await account('exam@example.test', 'Barbara Liskov');

const linux = course('linux-basics').exercises.map((e) => e.id);
const k8s = course('kubernetes-basics').exercises.map((e) => e.id);
await progress(learner, [...linux, ...k8s.slice(0, 9)]);
// One exercise in progress, so the dashboard has something to continue.
await sql`INSERT INTO exercise_progress (user_id, exercise_id, checks_passed, checks_total, hints_used)
	VALUES (${learner}, ${k8s[9]}, 1, 2, 1) ON CONFLICT DO NOTHING`;
for (const b of ['first-steps', 'ten-exercises', 'course:linux-basics'])
	await sql`INSERT INTO badge (user_id, badge) VALUES (${learner}, ${b}) ON CONFLICT DO NOTHING`;
await sql`INSERT INTO certificate (user_id, course_id, name)
	VALUES (${learner}, 'linux-basics', 'Grace Hopper') ON CONFLICT DO NOTHING`;
await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, current_period_end)
	VALUES ('sub_demo_learner', ${learner}, 'cus_demo_learner', 'pro', 'active', now() + interval '25 days')
	ON CONFLICT (id) DO UPDATE SET status = 'active', current_period_end = EXCLUDED.current_period_end`;

await sql`INSERT INTO subscription (id, user_id, stripe_customer_id, plan, status, current_period_end)
	VALUES ('pass_demo_exam', ${examTaker}, 'cus_demo_exam', 'pass', 'paid', now() + interval '80 days')
	ON CONFLICT (id) DO UPDATE SET status = 'paid', current_period_end = EXCLUDED.current_period_end`;

// Teaching needs an organization on the Team plan that the teacher administers.
// Grace stays out of it: members get the Team plan, and she is the Pro learner.
const [org] = await sql<{ id: string }[]>`
	INSERT INTO organization (id, name, slug, created_at) VALUES (${randomUUID()}, 'Demo Corp', 'demo-corp', now())
	ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`;
await sql`DELETE FROM member WHERE organization_id = ${org.id}`;
await sql`INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES
	(${randomUUID()}, ${org.id}, ${teacher}, 'owner', now())`;
await sql`INSERT INTO subscription (id, organization_id, user_id, stripe_customer_id, plan, status, seats, current_period_end)
	VALUES ('sub_demo_team', ${org.id}, ${teacher}, 'cus_demo_team', 'team', 'active', 12, now() + interval '300 days')
	ON CONFLICT (id) DO UPDATE SET status = 'active', seats = EXCLUDED.seats, current_period_end = EXCLUDED.current_period_end`;

// A workshop running now, so the teacher console and the learner banner have data.
const [ws] = await sql<{ id: string }[]>`
	INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
	VALUES (${org.id}, ${teacher}, 'Kubernetes basics, half day', 'DEMO-2026', 'kubernetes-basics', 12,
		now() - interval '30 minutes', now() + interval '4 hours')
	ON CONFLICT (code) DO UPDATE SET seats = EXCLUDED.seats, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at,
		ended_at = NULL, broadcast = NULL, organization_id = EXCLUDED.organization_id
	RETURNING id`;
await sql`INSERT INTO workshop_member (workshop_id, user_id, role) VALUES
	(${ws.id}, ${teacher}, 'instructor'), (${ws.id}, ${learner}, 'learner') ON CONFLICT DO NOTHING`;

const load = Number(process.env.SEED_LEARNERS ?? 0);
// The load test cannot read sign-in codes: it signs the cookie of these sessions (loadtest/k6.js).
for (let i = 1; i <= load; i++) {
	const id = await account(`load-${i}@example.test`, `Load Learner ${i}`);
	await sql`INSERT INTO session (id, token, user_id, expires_at, created_at, updated_at)
		VALUES (${`load-${i}`}, ${`load-session-${i}`}, ${id}, now() + interval '1 day', now(), now())
		ON CONFLICT (id) DO UPDATE SET user_id = EXCLUDED.user_id, expires_at = EXCLUDED.expires_at`;
}

await sql.end();
console.log(
	`seeded: admin ${admin.slice(0, 8)}, learner, new, teacher, exam; workshop DEMO-2026; ${load} load learners`
);
