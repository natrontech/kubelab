// Content format v2 loader (see .claude/skills/exercise-authoring).
// Pure Node, no SvelteKit imports: the content scripts use it too.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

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
};
export type Module = { id: string; title: string; intro: string; exercises: Exercise[] };
export type Course = {
	id: string;
	title: string;
	summary: string;
	level: string;
	certificate: boolean;
	track?: string;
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

export function loadContent(root: string): Course[] {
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
						loadExercise(join(mdir, e), courseId, moduleId, strip(e))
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
				modules,
				exercises,
				minutes: exercises.reduce((s, e) => s + e.minutes, 0),
				xp: exercises.reduce((s, e) => s + e.xp, 0)
			};
		});
}

function loadExercise(dir: string, courseId: string, moduleId: string, slug: string): Exercise {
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
		id: `${moduleId}/${slug}`,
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
		dir
	};
}

/** Problems that make an exercise unusable. Empty means valid. */
export function lint(courses: Course[]): string[] {
	const errs: string[] = [];
	const ids = new Set<string>();
	for (const c of courses) {
		if (!c.title) errs.push(`${c.id}: course.yaml has no title`);
		for (const e of c.exercises) {
			if (ids.has(e.id)) errs.push(`${e.id}: duplicate id`);
			ids.add(e.id);
			if (!e.title) errs.push(`${e.id}: no title`);
			if (!e.readme.trim()) errs.push(`${e.id}: README.md is empty`);
			if (!e.checks.length) errs.push(`${e.id}: no checks`);
			if (!e.solutionScript.replace(/^#.*$/gm, '').trim())
				errs.push(`${e.id}: solution.sh is empty`);
			if (!['k3s', 'k3d', 'kind', 'linux'].includes(e.topology))
				errs.push(`${e.id}: bad topology ${e.topology}`);
		}
	}
	return errs;
}
