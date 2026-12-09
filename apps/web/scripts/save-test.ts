// Proves that a lab is saved and restored (deploy/platform.sh test): a marker file under
// /root, which the archive covers, must be there again in the next lab of the same test
// user. Then it removes what it made: the lab, the saved lab in object storage and the user.
import { randomBytes } from 'node:crypto';
import { dropSaved, newEnv, newUser, run, sleep, sql, TEST_DOMAIN } from './lab.ts';

const file = '/root/kubelab-save-test';
const marker = randomBytes(8).toString('hex');
const since = (t: number) => `${((Date.now() - t) / 1000).toFixed(0)}s`;
// Known before anything is made: a run that ends at any point cleans up after itself.
const user = `save-test-${randomBytes(4).toString('hex')}`;

/** Ends the user's lab without saving it. */
const endLab = () =>
	sql`UPDATE environment SET state = 'stopping', persist = false, updated_at = now()
		WHERE user_id = ${user} AND state IN ('requested', 'provisioning', 'ready')`;

// Ctrl-C ends the run at its next step: a lab that boots is ended at once, no further lab
// starts, and the cleanup at the end still runs. It is the only one, so nothing races it.
let stopped = false;
for (const sig of ['SIGINT', 'SIGTERM'] as const)
	process.on(sig, () => {
		if (!stopped) console.error('save test: stopped, removing what it made');
		stopped = true;
		endLab().catch(() => {});
	});

/** The next lab of the test user. */
function lab() {
	if (stopped) throw new Error('stopped');
	return newEnv('save-test', undefined, { persist: true, user });
}

/** Ends the user's lab without saving it, then removes the saved lab and the user. */
async function cleanup() {
	const t = Date.now();
	await endLab();
	// A save that still runs takes its time: the gateway refuses the discard until it ends.
	for (;;) {
		const [{ n }] = await sql`SELECT count(*)::int AS n FROM environment WHERE user_id = ${user}
			AND state IN ('requested', 'provisioning', 'ready', 'stopping')`;
		if (!n) break;
		if (Date.now() - t > 900_000)
			throw new Error(
				`the lab of ${user} did not stop in 15 minutes: it, its saved lab and the user stay`
			);
		await sleep(1000);
	}
	await dropSaved(user);
	console.log(`save test: lab ended unsaved, saved lab and test user removed in ${since(t)}`);
}

try {
	// A run that died with its tunnel leaves its user and maybe a saved lab. Nothing else removes
	// a verified test account, so the next run does. An hour is longer than any run.
	const old = await sql`SELECT id FROM "user" u WHERE id LIKE 'save-test-%'
		AND email LIKE ${'%' + TEST_DOMAIN} AND created_at < now() - interval '1 hour'
		AND NOT EXISTS (SELECT 1 FROM environment WHERE user_id = u.id
			AND state IN ('requested', 'provisioning', 'ready', 'stopping'))`;
	for (const { id } of old) await dropSaved(id);
	console.log(`save test: leftover test users of earlier runs removed: ${old.length}`);

	await newUser(user);
	const first = await lab();
	console.log(`save test: lab ready in ${first.seconds.toFixed(0)}s`);
	const w = await run(first.envId, `printf %s ${marker} > ${file}`, 30);
	if (w.exit_code !== 0) throw new Error(`marker not written: ${w.stderr}`);

	// Stop it the way the app does (stopEnv in src/lib/server/lab.ts).
	const t = Date.now();
	await sql`UPDATE environment SET state = 'stopping', stopped_at = now(), updated_at = now()
		WHERE id = ${first.envId} AND state = 'ready'`;
	// Saved is how the app reads it (routes/api/env): persist is still set on the stopped
	// lab. The orchestrator clears it when the archive fails.
	for (;;) {
		const [e] = await sql`SELECT state, persist FROM environment WHERE id = ${first.envId}`;
		if (e.state === 'stopped') {
			if (!e.persist) throw new Error('the lab stopped, but it was not saved');
			break;
		}
		if (Date.now() - t > 900_000) throw new Error('the lab did not stop in 15 minutes');
		await sleep(1000);
	}
	console.log(`save test: stopped and saved in ${since(t)}`);

	const next = await lab();
	console.log(`save test: next lab ready in ${next.seconds.toFixed(0)}s`);
	const r = await run(next.envId, `cat ${file}`, 30);
	if (r.stdout.trim() !== marker) {
		const [e] = await sql`SELECT persist, error FROM environment WHERE id = ${next.envId}`;
		throw new Error(
			`the marker is gone: the next lab did not get the saved one${e.persist ? '' : ` (${e.error ?? 'not restored'})`}`
		);
	}
	console.log('save test: marker read back, the saved lab was restored');
} catch (e) {
	if (!stopped) console.error(`save test: FAILED: ${e instanceof Error ? e.message : e}`);
	process.exitCode = 1;
} finally {
	await cleanup().catch((e) => {
		console.error(`save test: cleanup failed: ${e.message}`);
		process.exitCode = 1;
	});
	await sql.end();
}
