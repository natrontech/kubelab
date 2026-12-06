// Proves every task in a real environment (ADR 0005, verify ladder) for two seeds:
// after setup the checks fail, after the solution they pass, and after setup runs
// again they fail again. Needs the local stack, gateway and orchestrator (`make dev`).
//
// Usage: node scripts/content-test.ts [filter]   filter matches exercise id prefixes
import { loadPacks, renderExercise, type Exercise } from '../src/lib/server/content.ts';
import { checks, dropEnv, newEnv, run, sql } from './lab.ts';
import { cleanupOthers } from '../src/lib/server/task.ts';

const filter = (process.argv[2] ?? '').replace(/^content\//, '').replace(/\/$/, '');
const packs = [
	process.env.CONTENT_DIR ?? '../../content',
	...(process.env.CONTENT_PACKS ?? '').split(',').filter(Boolean)
];
const exercises = loadPacks(packs)
	.flatMap((c) => c.exercises)
	.filter((e) => !filter || e.id.startsWith(filter) || e.dir.includes(filter));
if (!exercises.length) {
	console.error(`no exercise matches "${filter}"`);
	process.exit(2);
}

const tail = (s: string, n = 300) => s.slice(-n);

/** Real VMs run systemd; the docker driver's container does not. */
const isVm = async (envId: string) =>
	(await run(envId, '[ -d /run/systemd/system ]', 10)).exit_code === 0;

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
		if ((await checks(envId, e, seed)).every((c) => c.passed))
			return `${at}: all checks pass right after setup: the task is already solved`;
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
	if ((await checks(envId, e, last)).every((c) => c.passed))
		return 'all checks pass after setup ran again: setup does not reset the task';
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
console.log(`testing ${exercises.length} exercises in ${workers} environments`);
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
