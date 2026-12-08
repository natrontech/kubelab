// Proves every task in a real environment (ADR 0005, verify ladder) for two seeds:
// after setup the checks fail (guards may pass), after the solution they pass, and
// after setup runs again they fail again. Needs the local stack, gateway and orchestrator (`make dev`).
//
// Usage: node scripts/content-test.ts [filter...]   a filter matches an exercise id prefix or a
// directory. Exercises run in filter order, so CI runs the changed ones before its smoke set.
import { loadPacks, renderExercise, type Exercise } from '../src/lib/server/content.ts';
import { checks, dropEnv, newEnv, run, sql } from './lab.ts';
import { cleanupOthers } from '../src/lib/server/task.ts';

const filters = process.argv.slice(2).map((f) => f.replace(/^content\//, '').replace(/\/$/, ''));
const packs = [
	process.env.CONTENT_DIR ?? '../../content',
	...(process.env.CONTENT_PACKS ?? '').split(',').filter(Boolean)
];
const all = loadPacks(packs).flatMap((c) => c.exercises);
const hits = (e: Exercise, f: string) => e.id.startsWith(f) || e.dir.includes(f);
const rank = (e: Exercise) => (filters.length ? filters.findIndex((f) => hits(e, f)) : 0);
const missing = filters.filter((f) => !all.some((e) => hits(e, f)));
if (missing.length) {
	console.error(`no exercise matches "${missing.join('", "')}"`);
	process.exit(2);
}
const matching = all.filter((e) => rank(e) >= 0).sort((a, b) => rank(a) - rank(b));
// CONTENT_TEST_SHARD=2/4 tests every fourth exercise from the second on. CI splits the suite
// over runners this way; the shards together test every exercise once.
const [shard, shards] = (process.env.CONTENT_TEST_SHARD ?? '1/1').split('/').map(Number);
if (!(shards >= 1 && shard >= 1 && shard <= shards)) {
	console.error(`CONTENT_TEST_SHARD: want i/n with 1 <= i <= n`);
	process.exit(2);
}
const exercises = matching.filter((_, i) => i % shards === shard - 1);

const tail = (s: string, n = 300) => s.slice(-n);

/** Real VMs run systemd; the docker driver's container does not. */
const isVm = async (envId: string) =>
	(await run(envId, '[ -d /run/systemd/system ]', 10)).exit_code === 0;

/** A check other than a guard that passes before the learner starts gives free exam credit. */
async function passingEarly(envId: string, e: Exercise, seed: string) {
	const guards = new Set(e.task?.checks.filter((c) => c.guard).map((c) => c.id));
	const early = (await checks(envId, e, seed)).filter((c) => c.passed && !guards.has(c.id));
	if (!early.length) return null;
	const ids = early.map((c) => c.id).join(', ');
	return `${e.id}: ${early.length > 1 ? 'checks' : 'check'} ${ids} passed before the learner did anything. Make it fail until the task is solved, or mark it \`guard: true\` if it only proves the learner broke nothing.`;
}

async function testOne(envId: string, e: Exercise, vm: boolean): Promise<string | null> {
	if (!e.task) return `task.yaml: ${e.taskError}`;
	if (e.task.vm && !vm) return 'skip';
	// Like the learn page: other exercises' namespaces go before this one starts.
	await run(envId, cleanupOthers(e.id), 60);
	let setup = '';
	let solution = '';
	let last = '';
	for (const seed of ['content-test-a', 'content-test-b']) {
		const r = renderExercise(e, seed);
		const at = `seed ${seed} ${JSON.stringify(r.params)}`;
		setup = r.setup;
		solution = r.solutionScript;
		last = seed;
		const s = await run(envId, setup, 180);
		if (s.exit_code !== 0)
			return `${at}: setup exited ${s.exit_code}: ${tail(s.stderr || s.stdout)}`;
		const early = await passingEarly(envId, e, seed);
		if (early) return `${at}: right after setup, ${early}`;
		const sol = await run(envId, r.solutionScript, 240);
		if (sol.exit_code !== 0)
			return `${at}: solution exited ${sol.exit_code}: ${tail(sol.stderr || sol.stdout)}`;
		// wait: `lab check` polls until every check passes or `within` runs out.
		const failed = (await checks(envId, e, seed, true)).filter((c) => !c.passed);
		if (failed.length)
			return `${at}: checks fail after solution: ${failed.map((c) => `${c.id}: ${tail(c.message, 200)}`).join('; ')}`;
	}
	const again = await run(envId, setup, 180);
	if (again.exit_code !== 0)
		return `setup is not idempotent: exited ${again.exit_code}: ${tail(again.stderr || again.stdout)}`;
	const reset = await passingEarly(envId, e, last);
	if (reset) return `after setup ran again, ${reset} Setup may not reset the task.`;
	// Leave the cluster working for the next exercise in this environment
	// (some setups break CoreDNS or cordon the node).
	const clean = await run(envId, solution, 240);
	if (clean.exit_code !== 0)
		return `solution after the last setup exited ${clean.exit_code}: ${tail(clean.stderr || clean.stdout)}`;
	return null;
}

// CONTENT_TEST_PARALLEL environments work through one queue. Keep it at or below LAB_MAX_VMS.
const workers = Math.max(
	1,
	Math.min(Number(process.env.CONTENT_TEST_PARALLEL ?? 1), exercises.length)
);
const queue = [...exercises];
let failures = 0;
let skipped = 0;
// A stopped run drops its environments; they would hold VMs for their 2 hour idle limit.
const live = new Set<string>();
for (const sig of ['SIGINT', 'SIGTERM'] as const)
	process.once(sig, async () => {
		await Promise.allSettled([...live].map(dropEnv));
		process.exit(130);
	});
async function worker() {
	const { envId, seconds } = await newEnv('ct', (id) => live.add(id));
	console.log(`environment ready in ${seconds.toFixed(0)}s`);
	try {
		const vm = await isVm(envId);
		for (let e = queue.shift(); e; e = queue.shift()) {
			const t = Date.now();
			let err: string | null;
			try {
				err = await testOne(envId, e, vm);
			} catch (x) {
				err = String(x);
			}
			const s = ((Date.now() - t) / 1000).toFixed(0).padStart(3);
			if (err === 'skip') {
				console.log(
					`skip ${s}s ${e.id}: needs a real VM (vm: true), run it with deploy/platform.sh test dev`
				);
				skipped++;
				continue;
			}
			console.log(`${err ? 'FAIL' : 'ok  '} ${s}s ${e.id}${err ? `\n       ${err}` : ''}`);
			if (err) failures++;
		}
	} finally {
		await dropEnv(envId);
		live.delete(envId);
	}
}
console.log(
	`testing ${exercises.length} exercises in ${workers} environments${shards > 1 ? ` (shard ${shard}/${shards})` : ''}`
);
try {
	const done = await Promise.allSettled(Array.from({ length: workers }, worker));
	for (const d of done) if (d.status === 'rejected') throw d.reason;
} finally {
	await sql.end();
}
const tested = exercises.length - skipped;
console.log(
	`${tested - failures}/${tested} passed${skipped ? `, ${skipped} skipped (need a real VM)` : ''}`
);
process.exitCode = failures ? 1 : 0;
