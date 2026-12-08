// The local lab plane for content scripts: environments in Postgres, exec through the gateway.
// Needs the local stack, gateway and orchestrator (`make dev`).
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { renderExercise, type Exercise } from '../src/lib/server/content.ts';
import { checkScript, checkSpec, parseCheckOutput } from '../src/lib/server/task.ts';

const env = (k: string, d = '') => process.env[k] ?? d;
export const sql = postgres(
	env('DATABASE_URL', 'postgres://kubelab:kubelab@127.0.0.1:55433/kubelab'),
	{
		onnotice: () => {}
	}
);
const GW = env('LAB_GATEWAY_API', 'http://127.0.0.1:8081');
const TOKEN = env('LAB_INTERNAL_TOKEN', 'dev-internal-token');

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Test users only: these scripts also run against the platform database through tunnels
// (deploy/platform.sh), where a real learner's environment must stay out of reach.
export const TEST_DOMAIN = '@test.kubelab.ch';
async function testUser(envId: string): Promise<string> {
	const [e] = await sql`SELECT u.id FROM environment e JOIN "user" u ON u.id = e.user_id
		WHERE e.id = ${envId} AND u.email LIKE ${'%' + TEST_DOMAIN}`;
	if (!e) throw new Error(`environment ${envId} does not belong to a test user`);
	return e.id as string;
}

export type Res = { exit_code: number; stdout: string; stderr: string };
export async function run(envId: string, script: string, timeout = 60): Promise<Res> {
	await testUser(envId);
	const r = await fetch(`${GW}/internal/exec`, {
		method: 'POST',
		headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
		body: JSON.stringify({ env_id: envId, script, timeout })
	});
	if (!r.ok) throw new Error(`gateway ${r.status}: ${await r.text()}`);
	return r.json();
}

/** A throwaway test user with the given id. */
export async function newUser(user: string) {
	await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${user}, 'Content test', ${user + TEST_DOMAIN}, true, now(), now())`;
	return user;
}

/** A throwaway user with a ready environment. */
/** onCreate gets the id before the wait, so a stopped run can drop a booting environment. */
/** persist: the lab is saved when it stops and restored at the start. user: a test user that is there already. */
export async function newEnv(
	prefix: string,
	onCreate?: (envId: string, user: string) => void,
	{ persist = false, user = '' } = {}
) {
	user ||= await newUser(`${prefix}-${randomBytes(4).toString('hex')}`);
	const [row] = await sql`INSERT INTO environment (user_id, persist, idle_minutes, expires_at)
		SELECT id, ${persist}, 120, now() + interval '3 hours' FROM "user"
		WHERE id = ${user} AND email LIKE ${'%' + TEST_DOMAIN} RETURNING id`;
	if (!row) throw new Error(`${user} is not a test user`);
	const envId: string = row.id;
	onCreate?.(envId, user);
	const t0 = Date.now();
	try {
		for (;;) {
			const [{ state, error }] =
				await sql`SELECT state, error FROM environment WHERE id = ${envId}`;
			if (state === 'ready') return { user, envId, seconds: (Date.now() - t0) / 1000 };
			if (['failed', 'stopping', 'stopped'].includes(state))
				throw new Error(`environment ${state}: ${error}`);
			if (Date.now() - t0 > 300_000) throw new Error('environment not ready after 5 minutes');
			await sleep(1000);
		}
	} catch (x) {
		await dropEnv(envId);
		throw x;
	}
}

/** Stops the environment; the user row goes once the orchestrator has released it. */
export async function dropEnv(envId: string) {
	const user = await testUser(envId);
	await sql`UPDATE environment SET state = 'stopping' WHERE id = ${envId} AND state <> 'stopped'`;
	for (let i = 0; i < 30; i++) {
		const [{ n }] = await sql`SELECT count(*)::int AS n FROM environment
			WHERE user_id = ${user} AND state <> 'stopped'`;
		if (!n) break;
		await sleep(1000);
	}
	await sql`DELETE FROM "user" WHERE id = ${user} AND NOT EXISTS
		(SELECT 1 FROM environment WHERE user_id = ${user} AND state <> 'stopped')`;
}

/** Removes a test user's saved lab, then the user. The gateway refuses while a lab of theirs is live. */
export async function dropSaved(user: string) {
	const [real] =
		await sql`SELECT 1 FROM "user" WHERE id = ${user} AND email NOT LIKE ${'%' + TEST_DOMAIN}`;
	if (real) throw new Error(`${user} is not a test user`);
	const r = await fetch(`${GW}/internal/discard`, {
		method: 'POST',
		headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
		body: JSON.stringify({ user_id: user })
	});
	if (!r.ok) throw new Error(`gateway ${r.status}: ${await r.text()}`);
	await sql`DELETE FROM "user" WHERE id = ${user} AND email LIKE ${'%' + TEST_DOMAIN}`;
}

/** Runs an exercise's checks with one `lab check` call. wait: poll until they pass. */
export async function checks(envId: string, e: Exercise, seed = '', wait = false) {
	if (!e.task) return [];
	const spec = checkSpec(e.task, renderExercise(e, seed).params, wait);
	const r = await run(envId, checkScript(spec), wait ? 240 : 60);
	return parseCheckOutput(e.task, r.stdout, r.stderr || r.stdout).map((c) => ({
		id: c.id,
		passed: c.passed,
		message: c.message ?? ''
	}));
}
