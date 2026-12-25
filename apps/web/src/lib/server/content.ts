// Content loader for task format v3 (ADR 0005, task.ts).
// Pure Node, no SvelteKit imports: the content scripts use it too.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import {
	badNamespace,
	checkSpec,
	fill,
	renderParams,
	setupScript,
	taskSchema,
	type Params,
	type Task
} from './task.ts';
import { COLORS, ICONS, courseLook, type CourseColor, type CourseIcon } from '../course-look.ts';

export type Exercise = {
	id: string;
	courseId: string;
	moduleId: string;
	title: string;
	difficulty: string;
	minutes: number;
	xp: number;
	topology: 'k3s' | 'linux';
	readme: string;
	checks: { id: string; title: string }[];
	hints: string[];
	solution: string;
	dir: string;
	/** Missing when task.yaml is missing or invalid: see taskError. */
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
	/** The modules narrowed Free opens, from `free` in course.yaml (default 1). See opens() in plans.ts. */
	free: number;
	track?: string;
	/** Learning path: the courses this one follows, from `after` in course.yaml. See path.ts. */
	after: string[];
	/** The course's own look, from course.yaml: see course-look.ts. */
	icon: CourseIcon;
	color: CourseColor;
	/** Set when course.yaml names an unknown icon or color. */
	lookError?: string;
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
				free: meta.free ?? 1,
				track: meta.track,
				after: [meta.after ?? []].flat().map(String),
				...courseLook(meta.icon, meta.color),
				// Optional: a pack without a look gets the neutral one. A typo is an error.
				lookError:
					(meta.icon !== undefined && !ICONS.includes(meta.icon)) ||
					(meta.color !== undefined && !COLORS.includes(meta.color))
						? `course.yaml: icon is one of ${ICONS.join(', ')}; color is one of ${COLORS.join(', ')}`
						: undefined,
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
	const file = join(dir, 'task.yaml');
	const r = existsSync(file) ? taskSchema.safeParse(parse(read(file))) : undefined;
	const t = r?.success ? r.data : undefined;
	return {
		id: `${moduleId}/${slug}`,
		courseId,
		moduleId,
		title: t?.title ?? slug,
		difficulty: t?.difficulty ?? 'beginner',
		minutes: t?.minutes ?? 5,
		xp: t?.xp ?? 10,
		topology: t?.topology ?? 'k3s',
		readme: read(join(dir, 'README.md')),
		checks: (t?.checks ?? []).map((c) => ({ id: c.id, title: c.title })),
		hints: t?.hints ?? [],
		solution: read(join(dir, 'solution.md')),
		dir,
		task: t,
		taskError: !r
			? 'task.yaml is missing'
			: r.success
				? undefined
				: r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
		objectives: t?.objectives ?? [],
		concepts: t?.concepts ?? [],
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
	// A broken task.yaml (lint stops it in CI) renders with no checks: it never completes.
	if (!ex.task)
		return {
			params: {},
			readme: ex.readme,
			hints: [],
			solution: ex.solution,
			checks: [],
			setup: '',
			solutionScript: ''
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

/** Why the solution works: the prose after its last code block. The workspace shows it once the checks pass. */
export function explanation(solution: string): string {
	const end = solution.lastIndexOf('```');
	return (end < 0 ? solution : solution.slice(end + 3)).trim();
}

/** Problems that make an exercise unusable. Empty means valid. */
export function lint(courses: Course[]): string[] {
	const errs: string[] = [];
	const ids = new Set<string>();
	const courseIds = new Set<string>();
	for (const c of courses) {
		if (!c.title) errs.push(`${c.id}: course.yaml has no title`);
		if (courseIds.has(c.id)) errs.push(`${c.id}: duplicate course id`);
		if (c.lookError) errs.push(`${c.id}: ${c.lookError}`);
		if (!Number.isInteger(c.free) || c.free < 1 || c.free > c.modules.length)
			errs.push(
				`${c.id}: free in course.yaml is a whole number from 1 to ${c.modules.length}, the modules`
			);
		// Only earlier courses: no typos, no cycles.
		for (const a of c.after)
			if (!courseIds.has(a))
				errs.push(`${c.id}: after names ${a}, which is not a course before it`);
		courseIds.add(c.id);
		if (!/^(public|org:[A-Za-z0-9_-]+)$/.test(c.visibility))
			errs.push(`${c.id}: pack.yaml needs visibility public or org:<organization id>`);
		for (const e of c.exercises) {
			if (ids.has(e.id)) errs.push(`${e.id}: duplicate id`);
			ids.add(e.id);
			if (!e.title) errs.push(`${e.id}: no title`);
			if (!e.readme.trim()) errs.push(`${e.id}: README.md is empty`);
			// As in the real exam, the docs are part of the work: each task points to one page.
			else if (!/\]\(https:\/\//.test(e.readme))
				errs.push(`${e.id}: README.md links no documentation page`);
			if (explanation(e.solution).split(/\s+/).length < 15)
				errs.push(
					`${e.id}: solution.md needs a paragraph after its last code block that says why it works`
				);
			if (e.taskError) {
				errs.push(`${e.id}: task.yaml: ${e.taskError}`);
				continue;
			}
			errs.push(...lintTask(e));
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
	// Every value of every param, not only three seeds: an int range can run past a valid port.
	for (const [k, p] of Object.entries(t.params))
		for (const v of 'pick' in p ? p.pick : p.int)
			try {
				checkSpec(t, { ...renderParams(t, e.id, 'a'), [k]: v });
			} catch (x) {
				errs.push(`${e.id}: ${k}=${v}: ${(x as Error).message}`);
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
		try {
			checkSpec(t, r.params);
		} catch (x) {
			errs.push(`${e.id}: ${(x as Error).message}`);
			break;
		}
		const m = texts.map((x) => left.exec(x)?.[1]).find(Boolean);
		if (m) {
			errs.push(`${e.id}: {{${m}}} is not a param`);
			break;
		}
	}
	return errs;
}
