// Content loader. An exercise with a task.yaml is format v3 (ADR 0005, task.ts);
// the rest is format v2 (shell scripts) until it is migrated.
// Pure Node, no SvelteKit imports: the content scripts use it too.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import {
	badNamespace,
	fill,
	renderParams,
	setupScript,
	taskSchema,
	type Params,
	type Task
} from './task.ts';

export type Check = { id: string; title: string; script: string };
export type Exercise = {
	id: string;
	courseId: string;
	moduleId: string;
	title: string;
	difficulty: string;
	minutes: number;
	xp: number;
	topology: 'k3s' | 'k3d' | 'kind' | 'linux';
	readme: string;
	setup: string;
	checks: Check[];
	hints: string[];
	solution: string;
	solutionScript: string;
	dir: string;
	task?: Task;
	taskError?: string;
	objectives: string[];
	concepts: string[];
	fixtures: Map<string, string>;
};
export type Module = { id: string; title: string; intro: string; exercises: Exercise[] };
export type Course = {
	id: string;
	title: string;
	summary: string;
	level: string;
	certificate: boolean;
	track?: string;
	/** The pack's id, and who may open its courses: `public` or `org:<organization id>`. */
	pack: string;
	visibility: string;
	modules: Module[];
	exercises: Exercise[];
	minutes: number;
	xp: number;
};

const strip = (name: string) => name.replace(/^\d+-/, '');
const dirs = (p: string) =>
	readdirSync(p)
		.filter((n) => statSync(join(p, n)).isDirectory())
		.sort();
const read = (p: string) => (existsSync(p) ? readFileSync(p, 'utf8') : '');

/**
 * The public content plus private packs (ADR 0005). A course id exists once: a
 * later pack never adds to an earlier course, so private exercises cannot land
 * in a public course. Problems go to errs.
 */
export function loadPacks(roots: string[], errs: string[] = []): Course[] {
	const seen = new Set<string>();
	return roots.flatMap((root) => {
		if (!existsSync(join(root, 'pack.yaml'))) {
			errs.push(`${root}: no pack.yaml, pack not loaded`);
			return [];
		}
		return loadContent(root).filter((c) => {
			if (seen.has(c.id)) {
				errs.push(`${root}: course ${c.id} exists in an earlier pack, not loaded`);
				return false;
			}
			seen.add(c.id);
			return true;
		});
	});
}

export function loadContent(root: string): Course[] {
	// Without pack.yaml nobody may open the pack's courses: fail closed.
	const pack = parse(read(join(root, 'pack.yaml')) || '{}') ?? {};
	const fdir = join(root, 'fixtures');
	const fixtures = new Map(
		existsSync(fdir)
			? readdirSync(fdir)
					.filter((f) => f.endsWith('.yaml'))
					.map((f) => [f.replace(/\.yaml$/, ''), read(join(fdir, f))] as const)
			: []
	);
	return dirs(root)
		.filter((c) => existsSync(join(root, c, 'course.yaml')))
		.map((c) => {
			const cdir = join(root, c);
			const meta = parse(read(join(cdir, 'course.yaml')));
			const courseId = strip(c);
			const modules: Module[] = dirs(cdir).map((m) => {
				const mdir = join(cdir, m);
				const mmeta = parse(read(join(mdir, 'module.yaml')) || '{}') ?? {};
				const moduleId = `${courseId}/${strip(m)}`;
				return {
					id: moduleId,
					title: mmeta.title ?? strip(m),
					intro: read(join(mdir, 'README.md')),
					exercises: dirs(mdir).map((e) =>
						loadExercise(join(mdir, e), courseId, moduleId, strip(e), fixtures)
					)
				};
			});
			const exercises = modules.flatMap((m) => m.exercises);
			return {
				id: courseId,
				title: meta.title,
				summary: meta.summary ?? '',
				level: meta.level ?? 'beginner',
				certificate: meta.certificate ?? false,
				track: meta.track,
				pack: String(pack.id ?? root),
				visibility: String(pack.visibility ?? 'none'),
				modules,
				exercises,
				minutes: exercises.reduce((s, e) => s + e.minutes, 0),
				xp: exercises.reduce((s, e) => s + e.xp, 0)
			};
		});
}

function loadExercise(
	dir: string,
	courseId: string,
	moduleId: string,
	slug: string,
	fixtures: Map<string, string>
): Exercise {
	const id = `${moduleId}/${slug}`;
	if (existsSync(join(dir, 'task.yaml'))) {
		const r = taskSchema.safeParse(parse(read(join(dir, 'task.yaml'))));
		const t = r.success ? r.data : undefined;
		return {
			id,
			courseId,
			moduleId,
			title: t?.title ?? slug,
			difficulty: t?.difficulty ?? 'beginner',
			minutes: t?.minutes ?? 5,
			xp: t?.xp ?? 10,
			topology: t?.topology ?? 'k3s',
			readme: read(join(dir, 'README.md')),
			setup: '',
			checks: (t?.checks ?? []).map((c) => ({ id: c.id, title: c.title, script: '' })),
			hints: t?.hints ?? [],
			solution: read(join(dir, 'solution.md')),
			solutionScript: t?.solution.run ?? '',
			dir,
			task: t,
			taskError: r.success
				? undefined
				: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
			objectives: t?.objectives ?? [],
			concepts: t?.concepts ?? [],
			fixtures
		};
	}
	const meta = parse(read(join(dir, 'exercise.yaml')));
	const cdir = join(dir, 'checks');
	const checks = existsSync(cdir)
		? readdirSync(cdir)
				.filter((f) => f.endsWith('.sh'))
				.sort()
				.map((f) => {
					const script = read(join(cdir, f));
					const title = script.match(/^# (.+)$/m)?.[1] ?? strip(f.replace(/\.sh$/, ''));
					return { id: strip(f.replace(/\.sh$/, '')), title, script };
				})
		: [];
	return {
		id,
		courseId,
		moduleId,
		title: meta.title,
		difficulty: meta.difficulty ?? 'beginner',
		minutes: meta.minutes ?? 5,
		xp: meta.xp ?? 10,
		topology: meta.topology ?? 'k3s',
		readme: read(join(dir, 'README.md')),
		setup: read(join(dir, 'setup.sh')),
		checks,
		hints: read(join(dir, 'hints.md'))
			.split(/^---$/m)
			.map((h) => h.trim())
			.filter(Boolean),
		solution: read(join(dir, 'solution.md')),
		solutionScript: read(join(dir, 'solution.sh')),
		dir,
		objectives: [],
		concepts: [],
		fixtures
	};
}

export type Rendered = {
	params: Params;
	readme: string;
	hints: string[];
	solution: string;
	checks: { id: string; title: string }[];
	setup: string;
	solutionScript: string;
};

/** The exercise as one learner sees it. The seed is the user id, or the exam attempt. */
export function renderExercise(ex: Exercise, seed: string): Rendered {
	if (!ex.task)
		return {
			params: {},
			readme: ex.readme,
			hints: ex.hints,
			solution: ex.solution,
			checks: ex.checks.map(({ id, title }) => ({ id, title })),
			setup: ex.setup,
			solutionScript: ex.solutionScript
		};
	const params = renderParams(ex.task, ex.id, seed);
	const f = (s: string) => fill(s, params);
	return {
		params,
		readme: f(ex.readme),
		hints: ex.hints.map(f),
		solution: f(ex.solution),
		checks: ex.task.checks.map((c) => ({ id: c.id, title: f(c.title) })),
		setup: setupScript(ex.task, ex.id, params, (n) => ex.fixtures.get(n) ?? ''),
		solutionScript: f(ex.task.solution.run)
	};
}

/** Problems that make an exercise unusable. Empty means valid. */
export function lint(courses: Course[]): string[] {
	const errs: string[] = [];
	const ids = new Set<string>();
	const courseIds = new Set<string>();
	for (const c of courses) {
		if (!c.title) errs.push(`${c.id}: course.yaml has no title`);
		if (courseIds.has(c.id)) errs.push(`${c.id}: duplicate course id`);
		courseIds.add(c.id);
		if (!/^(public|org:[A-Za-z0-9_-]+)$/.test(c.visibility))
			errs.push(`${c.id}: pack.yaml needs visibility public or org:<organization id>`);
		for (const e of c.exercises) {
			if (ids.has(e.id)) errs.push(`${e.id}: duplicate id`);
			ids.add(e.id);
			if (!e.title) errs.push(`${e.id}: no title`);
			if (!e.readme.trim()) errs.push(`${e.id}: README.md is empty`);
			if (e.taskError) {
				errs.push(`${e.id}: task.yaml: ${e.taskError}`);
				continue;
			}
			if (e.task) errs.push(...lintTask(e));
			if (!e.checks.length) errs.push(`${e.id}: no checks`);
			if (!e.solutionScript.replace(/^#.*$/gm, '').trim())
				errs.push(`${e.id}: solution.sh is empty`);
			if (!['k3s', 'k3d', 'kind', 'linux'].includes(e.topology))
				errs.push(`${e.id}: bad topology ${e.topology}`);
		}
	}
	return errs;
}

/** Render with three seeds: every {{param}} resolves, every check id is unique. */
function lintTask(e: Exercise): string[] {
	const t = e.task!;
	const errs: string[] = [];
	for (const f of t.setup.fixtures)
		if (!e.fixtures.has(f.name)) errs.push(`${e.id}: unknown fixture ${f.name}`);
	for (const n of t.namespaces)
		for (const k of [...n.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1])) {
			const p = t.params[k];
			const values = !p ? [] : 'pick' in p ? p.pick : p.int.map(String);
			for (const v of values) {
				const ns = fill(n, { ...renderParams(t, e.id, 'a'), [k]: v });
				if (badNamespace(ns)) errs.push(`${e.id}: namespace ${ns} is not allowed`);
			}
		}
	const ids = t.checks.map((c) => c.id);
	if (new Set(ids).size !== ids.length) errs.push(`${e.id}: duplicate check ids`);
	const left = /\{\{\s*([a-zA-Z][a-zA-Z0-9]*)\s*\}\}/;
	for (const seed of ['a', 'b', 'c']) {
		let r: Rendered;
		try {
			r = renderExercise(e, seed);
		} catch (x) {
			errs.push(`${e.id}: ${(x as Error).message}`);
			break;
		}
		const texts = [
			r.readme,
			...r.hints,
			r.solution,
			r.setup,
			r.solutionScript,
			...r.checks.map((c) => c.title)
		];
		const m = texts.map((x) => left.exec(x)?.[1]).find(Boolean);
		if (m) {
			errs.push(`${e.id}: {{${m}}} is not a param`);
			break;
		}
	}
	return errs;
}
