// Volume data for timing the admin pages: a few months after launch, in bulk.
// Run on a fresh database after seed.ts:
//   CREATE DATABASE kubelab_vol; DATABASE_URL=.../kubelab_vol pnpm --filter web db:migrate
//   pnpm --filter web exec node scripts/seed.ts && pnpm --filter web exec node scripts/seed-volume.ts
// Local databases only. Not idempotent: run it once per database.
import postgres from 'postgres';

const url = process.env.DATABASE_URL ?? 'postgres://kubelab:kubelab@127.0.0.1:55433/kubelab';
if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) {
	console.error('seed-volume: refusing to run against a non-local database');
	process.exit(1);
}
const sql = postgres(url, { onnotice: () => {} });
const N = Number(process.env.VOLUME_USERS ?? 5000);
const t0 = Date.now();

// One transaction: a failed run leaves nothing behind.
await sql.begin(async (sql) => {
	// Sign-ups over 180 days, more of them recently.
	await sql`insert into "user" (id, name, email, email_verified, created_at, updated_at)
		select 'vol-' || g, 'Volume Learner ' || g, 'vol-' || g || '@example.test', true,
			now() - (random() ^ 2) * interval '180 days', now()
		from generate_series(1, ${N}) g`;

	// Labs: one VM each, about 3 % of starts fail, each ran 10 to 70 minutes.
	await sql`create temp table vol_env as
		select gen_random_uuid() as env, gen_random_uuid() as vm, 'vol-' || (1 + floor(random() * ${N}))::int as uid,
			(array['small', 'small', 'small', 'medium'])[1 + floor(random() * 4)::int] as size,
			now() - interval '1 hour' - random() * interval '90 days' as at, random() < 0.03 as failed,
			(10 + random() * 60) * interval '1 minute' as ran
		from generate_series(1, ${N * 8})`;
	await sql`insert into vm (id, provider, provider_id, size, state, env_id, boot_key_hash, created_at, paid_until,
			ready_at, deleted_at, updated_at)
		select vm, 'hetzner', 'vol-' || vm, size, 'deleted', env, 'x', at - interval '20 minutes',
			at - interval '20 minutes' + interval '1 hour' * ceil(extract(epoch from ran + interval '20 minutes') / 3600),
			at - interval '18 minutes', at + ran, at + ran
		from vol_env`;
	await sql`insert into environment (id, user_id, size, state, vm_id, requested_at, ready_at, last_activity_at,
			expires_at, stopped_at, updated_at, error)
		select env, uid, size, 'stopped', vm, at,
			case when failed then null else at + (20 + random() * 60) * interval '1 second' end,
			at + ran, at + interval '2 hours', at + ran, at + ran,
			case when failed then 'provisioning failed' end
		from vol_env`;
	await sql`insert into vm_assignment (user_id, environment_id, vm_id, started_at, ended_at)
		select uid, env, vm, at, at + ran from vol_env where not failed`;

	// Learning: events, check runs, finished exercises.
	await sql`insert into event (user_id, name, props, created_at)
		select 'vol-' || (1 + floor(random() * ${N}))::int, n,
			jsonb_build_object('exercise', 'kubernetes-basics/first-steps/run-pod'),
			now() - random() * interval '90 days'
		from generate_series(1, ${N * 60}),
		lateral (select (array['env_start', 'exercise_start', 'check_run', 'check_run', 'check_run',
			'exercise_complete', 'hint_open', 'course_open', 'sign_in', 'search_open', 'solution_view',
			'exam_start'])[1 + floor(random() * 12)::int] as n) x`;
	await sql`insert into check_run (user_id, exercise_id, passed, total, results, created_at)
		select uid, 'kubernetes-basics/first-steps/run-pod', p, 2, '[]', at + ran / 2
		from vol_env, lateral (select floor(random() * 3)::int as p) x`;
	await sql`insert into exercise_progress (user_id, exercise_id, checks_passed, checks_total, created_at, completed_at, xp)
		select 'vol-' || g, 'kubernetes-basics/first-steps/run-pod', 2, 2, now() - interval '30 days',
			now() - random() * interval '30 days', 20
		from generate_series(1, ${N}, 2) g`;

	// Money, support, errors, the pool log.
	await sql`insert into subscription (id, user_id, stripe_customer_id, plan, status, current_period_end, updated_at)
		select 'sub_vol_' || g, 'vol-' || g, 'cus_vol_' || g, 'pro',
			case when g % 10 = 0 then 'canceled' else 'active' end, now() + interval '20 days', now()
		from generate_series(1, ${N}, 15) g`;
	await sql`insert into support_message (from_address, subject, text, user_id, status, created_at)
		select 'vol-' || g || '@example.test', 'Question ' || g, 'Text of question ' || g, 'vol-' || g,
			case when g % 40 = 0 then 'escalated' when g % 12 = 0 then 'new' else 'done' end,
			now() - random() * interval '90 days'
		from generate_series(1, ${N / 10}) g`;
	await sql`insert into server_error (route, status, name, message, count, first_seen, last_seen)
		select '/app/route-' || (g % 20), 500, 'Error', 'Volume error ' || g, 1 + floor(random() * 50)::int,
			now() - random() * interval '30 days', now() - random() * interval '2 days'
		from generate_series(1, 200) g`;
	await sql`insert into pool_log (at, size, action, reason, idle, busy, target, lambda, reserved, min_pool)
		select now() - g * interval '1 minute', s, 'sample', '', 1 + g % 3, g % 5, 2, 0.5, 0, 1
		from generate_series(1, 60 * 24 * 7) g, unnest(array['small', 'medium']) s`;

	// Right now: 12 running labs, 3 warm VMs, 2 labs hanging in stopping, and in the last
	// 30 minutes 4 learners whose lab did not start and 2 VMs that never booted.
	await sql`create temp table vol_live as
		select gen_random_uuid() as env, gen_random_uuid() as vm, 'vol-' || g as uid, g,
			case when g <= 12 then 'ready' else 'stopping' end as state
		from generate_series(1, 14) g`;
	await sql`insert into vm (id, provider, provider_id, size, state, env_id, boot_key_hash, ip, created_at,
			paid_until, ready_at, last_seen_at, updated_at)
		select vm, 'hetzner', 'vol-live-' || g, 'small', case when state = 'ready' then 'ready' else 'deleting' end,
			env, 'x', '10.0.0.' || g, now() - interval '40 minutes', now() + interval '20 minutes',
			now() - interval '38 minutes', now(), now()
		from vol_live`;
	await sql`insert into environment (id, user_id, size, state, vm_id, requested_at, ready_at, last_activity_at,
			expires_at, updated_at)
		select env, uid, 'small', state, vm, now() - g * interval '3 minutes', now() - (g * 3 - 1) * interval '1 minute',
			now() - interval '2 minutes', now() + interval '1 hour',
			case when state = 'stopping' then now() - interval '45 minutes' else now() end
		from vol_live`;
	await sql`insert into vm (provider, provider_id, size, state, boot_key_hash, created_at, paid_until, ready_at, updated_at)
		select 'hetzner', 'vol-warm-' || g, 'small', 'ready', 'x', now() - interval '10 minutes',
			now() + interval '50 minutes', now() - interval '8 minutes', now()
		from generate_series(1, 3) g`;
	await sql`insert into environment (user_id, size, state, requested_at, expires_at, stopped_at, updated_at, error)
		select 'vol-' || (100 + g), 'small', 'stopped', now() - interval '20 minutes', now() + interval '1 hour',
			now() - interval '10 minutes', now() - interval '10 minutes', 'did not start in time'
		from generate_series(1, 4) g`;
	await sql`insert into pool_log (at, size, action, reason, idle, busy, target, lambda, reserved, min_pool)
		select now() - g * interval '5 minutes', 'small', 'delete', 'boot_failed', 1, 12, 4, 0.5, 0, 1
		from generate_series(1, 2) g`;
	await sql`insert into setting (key, value, updated_at) values ('orchestrator_status',
		'{"firewallOk":true,"paused":false,"targets":{"small":4,"medium":1},"sweep":null}', now())
		on conflict (key) do update set value = excluded.value, updated_at = now()`;
});

await sql`analyze`;
const [c] =
	await sql`select (select count(*) from "user")::int as users, (select count(*) from event)::int as events,
	(select count(*) from environment)::int as labs, (select count(*) from check_run)::int as checks`;
console.log(`seed-volume: ${JSON.stringify(c)} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await sql.end();
