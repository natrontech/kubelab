// The learner agent's hands (.claude/agents/learner.md). Exercises render with SEED (default "learner").
//   node apps/web/scripts/lab-exec.ts new                     a ready environment; prints its id
//   node apps/web/scripts/lab-exec.ts readme <exercise>       the task as the learner sees it
//   node apps/web/scripts/lab-exec.ts hint <exercise> <n>     hint n, counted from 1
//   node apps/web/scripts/lab-exec.ts <env> setup <exercise>  prepares the exercise
//   node apps/web/scripts/lab-exec.ts <env> run '<command>'   a command as the learner
//   node apps/web/scripts/lab-exec.ts <env> check <exercise>  the checks, one line each
//   node apps/web/scripts/lab-exec.ts <env> stop              ends the environment
import { fileURLToPath } from 'node:url';
import { loadPacks, renderExercise } from '../src/lib/server/content.ts';
import { checks, dropEnv, newEnv, run, sql } from './lab.ts';

const seed = process.env.SEED ?? 'learner';
const root = fileURLToPath(new URL('../../../content', import.meta.url));
const find = (id: string) => {
	const e = loadPacks([root, ...(process.env.CONTENT_PACKS ?? '').split(',').filter(Boolean)])
		.flatMap((c) => c.exercises)
		.find((x) => x.id === id);
	if (!e) throw new Error(`no exercise ${id}`);
	return e;
};

const [a, b, c] = process.argv.slice(2);
try {
	if (a === 'new') console.log((await newEnv('learner')).envId);
	else if (a === 'readme') console.log(renderExercise(find(b), seed).readme);
	else if (a === 'hint')
		console.log(renderExercise(find(b), seed).hints[Number(c) - 1] ?? 'No more hints.');
	else if (b === 'setup') {
		const r = await run(a, renderExercise(find(c), seed).setup, 180);
		console.log(r.exit_code === 0 ? 'ready' : `setup failed: ${r.stderr || r.stdout}`);
		process.exitCode = r.exit_code ? 1 : 0;
	} else if (b === 'run') {
		const r = await run(a, c, 60);
		process.stdout.write(r.stdout);
		process.stderr.write(r.stderr);
		process.exitCode = r.exit_code;
	} else if (b === 'check') {
		const res = await checks(a, find(c), seed);
		for (const r of res)
			console.log(`${r.passed ? 'ok  ' : 'FAIL'} ${r.id}: ${r.message.trim()}`);
		process.exitCode = res.length && res.every((r) => r.passed) ? 0 : 1;
	} else if (b === 'stop') await dropEnv(a);
	else {
		console.error('usage: see the comment at the top of apps/web/scripts/lab-exec.ts');
		process.exitCode = 2;
	}
} finally {
	await sql.end();
}
