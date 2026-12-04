// Runs every exercise in a real environment through the gateway:
// setup works, checks fail, solution works, checks pass, setup runs again.
// Needs the local stack, gateway and orchestrator (`make dev` or `make up` plus
// `make gateway` and `make orchestrator`).
//
// Usage: node scripts/content-test.ts [filter]   filter matches exercise id prefixes
import { randomBytes } from 'node:crypto';
import postgres from 'postgres';
import { loadContent, type Exercise } from '../src/lib/server/content.ts';

const env = (k: string, d?: string) => process.env[k] ?? d ?? '';
const sql = postgres(env('DATABASE_URL', 'postgres://kubelab:kubelab@127.0.0.1:55433/kubelab'), {
	onnotice: () => {}
});
const GW = env('LAB_GATEWAY_API', 'http://127.0.0.1:8081');
const TOKEN = env('LAB_INTERNAL_TOKEN', 'dev-internal-token');
const filter = (process.argv[2] ?? '').replace(/^content\//, '').replace(/\/$/, '');

const all = loadContent(env('CONTENT_DIR', '../../content')).flatMap((c) => c.exercises);
const exercises = all.filter((e) => !filter || e.id.startsWith(filter) || e.dir.includes(filter));
if (!exercises.length) {
	console.error(`no exercise matches "${filter}"`);
	process.exit(2);
}

type Res = { exit_code: number; stdout: string; stderr: string };
async function run(envId: string, script: string, timeout = 60): Promise<Res> {
	const r = await fetch(`${GW}/internal/exec`, {
		method: 'POST',
		headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
		body: JSON.stringify({ env_id: envId, script, timeout })
	});
	if (!r.ok) throw new Error(`gateway ${r.status}: ${await r.text()}`);
	return r.json();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function checks(envId: string, e: Exercise) {
	const out = [];
	for (const c of e.checks) out.push({ title: c.title, ...(await run(envId, c.script, 30)) });
	return out;
}

async function testOne(envId: string, e: Exercise): Promise<string | null> {
	const setup = e.setup ? await run(envId, e.setup, 180) : null;
	if (setup && setup.exit_code !== 0)
		return `setup exited ${setup.exit_code}: ${(setup.stderr || setup.stdout).slice(-300)}`;
	const before = await checks(envId, e);
	if (before.every((c) => c.exit_code === 0))
		return 'all checks pass right after setup: the task is already solved';
	const sol = await run(envId, e.solutionScript, 240);
	if (sol.exit_code !== 0)
		return `solution exited ${sol.exit_code}: ${(sol.stderr || sol.stdout).slice(-300)}`;
	let after = await checks(envId, e);
	for (let i = 0; i < 20 && !after.every((c) => c.exit_code === 0); i++) {
		await sleep(3000); // pods need a moment to run
		after = await checks(envId, e);
	}
	const failed = after.filter((c) => c.exit_code !== 0);
	if (failed.length)
		return `checks fail after solution: ${failed.map((c) => `${c.title}: ${(c.stdout + c.stderr).trim().slice(-200)}`).join('; ')}`;
	const again = e.setup ? await run(envId, e.setup, 180) : null;
	if (again && again.exit_code !== 0) return `setup is not idempotent: exited ${again.exit_code}`;
	return null;
}

const user = `ct-${randomBytes(4).toString('hex')}`;
await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
	VALUES (${user}, 'Content test', ${user + '@test.kubelab.ch'}, true, now(), now())`;
let envId = '';
let failures = 0;
try {
	[{ id: envId }] = await sql`INSERT INTO environment (user_id, persist, idle_minutes, expires_at)
		VALUES (${user}, false, 120, now() + interval '3 hours') RETURNING id`;
	const t0 = Date.now();
	for (;;) {
		const [{ state, error }] =
			await sql`SELECT state, error FROM environment WHERE id = ${envId}`;
		if (state === 'ready') break;
		if (['failed', 'stopping', 'stopped'].includes(state))
			throw new Error(`environment ${state}: ${error}`);
		if (Date.now() - t0 > 300_000) throw new Error('environment not ready after 5 minutes');
		await sleep(1000);
	}
	console.log(
		`environment ready in ${((Date.now() - t0) / 1000).toFixed(0)}s, testing ${exercises.length} exercises`
	);
	for (const e of exercises) {
		const t = Date.now();
		let err: string | null;
		try {
			err = await testOne(envId, e);
		} catch (x) {
			err = String(x);
		}
		const s = ((Date.now() - t) / 1000).toFixed(0).padStart(3);
		console.log(`${err ? 'FAIL' : 'ok  '} ${s}s ${e.id}${err ? `\n       ${err}` : ''}`);
		if (err) failures++;
	}
} finally {
	if (envId)
		await sql`UPDATE environment SET state = 'stopping' WHERE id = ${envId} AND state <> 'stopped'`;
	// The user row goes once the orchestrator has released the environment.
	setTimeout(async () => {
		await sql`DELETE FROM "user" WHERE id = ${user} AND NOT EXISTS (SELECT 1 FROM environment WHERE user_id = ${user} AND state <> 'stopped')`;
		await sql.end();
	}, 15000);
}
console.log(`${exercises.length - failures}/${exercises.length} passed`);
process.exitCode = failures ? 1 : 0;
