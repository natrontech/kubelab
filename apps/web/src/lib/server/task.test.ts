import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import {
	badNamespace,
	checkScript,
	checkSpec,
	cleanupOthers,
	parseCheckOutput,
	SETUP_MARK,
	renderParams,
	setupScript,
	startScript,
	taskSchema
} from '#lib/server/task.ts';

const task = taskSchema.parse({
	version: 1,
	title: 'T',
	difficulty: 'beginner',
	minutes: 5,
	xp: 10,
	objectives: ['o'],
	concepts: ['k8s.pod'],
	params: { ns: { pick: ['alpha', 'beta'] }, n: { int: [2, 4] } },
	namespaces: ['{{ns}}'],
	checks: [{ id: 'a', title: 'A in {{ns}}', k8s: { kind: 'pod', namespace: '{{ns}}' } }],
	solution: { run: 'true' }
});

describe('task format v3', () => {
	it('renders the same params for the same seed', () => {
		const p = renderParams(task, 'x/y', 'seed');
		expect(renderParams(task, 'x/y', 'seed')).toEqual(p);
		expect(['alpha', 'beta']).toContain(p.ns);
		expect(p.n).toBeGreaterThanOrEqual(2);
		expect(p.n).toBeLessThanOrEqual(4);
	});

	it('marks a task that needs a real VM (ADR 0016)', () => {
		expect(task.vm).toBe(false);
		const { vm: _, ...rest } = task;
		expect(taskSchema.parse({ ...rest, vm: true }).vm).toBe(true);
	});

	it('needs one check that is no guard', () => {
		const guarded = (guard: boolean) =>
			taskSchema.safeParse({ ...task, checks: task.checks.map((c) => ({ ...c, guard })) })
				.success;
		expect(guarded(true)).toBe(false);
		expect(guarded(false)).toBe(true);
	});

	it('rejects unsafe params and ranges', () => {
		const bad = (params: unknown) => !taskSchema.safeParse({ ...task, params }).success;
		expect(bad({ x: { pick: ['a b'] } })).toBe(true);
		expect(bad({ x: { pick: ['$(id)'] } })).toBe(true);
		expect(bad({ x: { int: [5, 2] } })).toBe(true);
		expect(bad({ x: { int: [-3, 2] } })).toBe(true);
		expect(!taskSchema.safeParse({ ...task, namespaces: ['a b'] }).success).toBe(true);
	});

	it('never resets a system namespace', () => {
		for (const ns of ['default', 'kube-system', 'kube-node-lease', 'A', '-x', ''])
			expect(badNamespace(ns)).toBe(true);
		expect(badNamespace('shop-1')).toBe(false);
		const t = { ...task, params: { ns: { pick: ['default'] } } };
		expect(() => setupScript(t, 'x/y', { ns: 'default' }, () => '')).toThrow();
	});

	it('cleanup spares the namespaces its own setup labels', () => {
		const id = 'kubernetes-basics/jobs/create-job';
		const own = setupScript(task, id, { ns: 'alpha' }, () => '').match(
			/kubelab\.ch\/task=(\S+)/
		)?.[1];
		expect(own).toBeTruthy();
		expect(cleanupOthers(id)).toContain(`'kubelab.ch/task,kubelab.ch/task!=${own}'`);
	});

	it('refuses a manifest line that ends the heredoc', () => {
		const t = {
			...task,
			setup: { fixtures: [], manifests: 'a: 1\nKUBELAB_MANIFESTS\nrm -rf /' }
		};
		expect(() => setupScript(t, 'x/y', { ns: 'alpha' }, () => '')).toThrow();
	});

	it('sends one spec line to lab check', () => {
		const s = checkScript(checkSpec(task, { ns: 'alpha', n: 2 }));
		expect(s.split('\n')).toHaveLength(4); // command, spec, tag, ''
		expect(s).toContain('"namespace":"alpha"');
	});

	it('renders an http port from a param and refuses one that is not a port', () => {
		const t = (port: number | string, pick: string[]) =>
			taskSchema.parse({
				...task,
				params: { ...task.params, p: { pick } },
				checks: [
					{ id: 'h', title: 'H', http: { service: 'web', port, host: '{{p}}.test' } }
				]
			});
		const spec = checkSpec(t('{{p}}', ['8080']), { ns: 'alpha', n: 2, p: '8080' });
		expect(spec.checks[0].http).toMatchObject({ port: 8080, host: '8080.test' });
		expect(checkSpec(t(80, ['x']), { ns: 'alpha', n: 2, p: 'x' }).checks[0].http?.port).toBe(
			80
		);
		expect(() => checkSpec(t('{{p}}', ['web']), { ns: 'alpha', n: 2, p: 'web' })).toThrow();
		expect(() => t('8080', ['x'])).toThrow();
	});

	it('treats VM output as hostile', () => {
		const one = (stdout: string) => parseCheckOutput(task, stdout)![0];
		expect(one('[{"id":"a","passed":"true"}]').passed).toBe(false);
		expect(one('[{"id":"a","passed":true}]').passed).toBe(true);
		// No result list for this task: the run failed, which is no answer at all.
		expect(parseCheckOutput(task, 'not json')).toBeNull();
		expect(
			parseCheckOutput(task, '[{"id":"a","passed":true},{"id":"b","passed":true}]')
		).toBeNull();
		const m = one(
			JSON.stringify([{ id: 'a', passed: false, message: 'x\u0000y' + '😀'.repeat(400) }])
		);
		expect(m.message).not.toContain('\u0000');
		expect(m.message!.length).toBeLessThanOrEqual(500);
		expect(m.message!.isWellFormed()).toBe(true);
	});
});

describe('packs', () => {
	it('loads a course id once and skips a pack without pack.yaml', async () => {
		const { mkdtempSync, mkdirSync, writeFileSync } = await import('node:fs');
		const { tmpdir } = await import('node:os');
		const { join, resolve } = await import('node:path');
		const { loadPacks } = await import('#lib/server/content.ts');
		const evil = mkdtempSync(join(tmpdir(), 'pack-'));
		writeFileSync(join(evil, 'pack.yaml'), 'id: evil\nvisibility: org:x\n');
		mkdirSync(join(evil, '01-kubernetes-basics'));
		writeFileSync(join(evil, '01-kubernetes-basics', 'course.yaml'), 'title: Shadow\n');
		const errs: string[] = [];
		const courses = loadPacks([resolve('../../content'), evil, join(evil, 'missing')], errs);
		const k = courses.filter((c) => c.id === 'kubernetes-basics');
		expect(k).toHaveLength(1);
		expect(k[0].visibility).toBe('public');
		expect(errs).toHaveLength(2);
	});
});

// Each start runs a real shell: slow on a busy laptop.
describe('setup mark', { timeout: 30_000 }, () => {
	// The start script as progress.ts runs it, with "setup ran" in place of the setup. A
	// stand-in kubectl logs its calls: the cleanup must never reach a real cluster from here.
	const dir = mkdtempSync(`${tmpdir()}/kl-`);
	const calls = `${dir}/kubectl.log`;
	writeFileSync(`${dir}/kubectl`, `#!/bin/sh\necho "$@" >> ${calls}\n`, { mode: 0o755 });
	const lab = () => `${mkdtempSync(`${dir}/lab-`)}/kubelab/exercise`;
	const start = (id: string, mark: string, fresh = false, unsolved: string[] = []) =>
		execFileSync(
			'bash',
			[
				'-c',
				startScript(id, 'echo setup ran\n', fresh, unsolved).replaceAll(SETUP_MARK, mark)
			],
			{ encoding: 'utf8', env: { PATH: `${dir}:/usr/bin:/bin` } }
		);

	it('skips the setup only when the lab holds this exercise, unless fresh', () => {
		const mark = lab();
		expect(start('a/b/c', mark)).toBe('setup ran\n');
		expect(start('a/b/c', mark)).toBe('');
		expect(start('a/b/c', mark, true)).toBe('setup ran\n');
		expect(start('a/b/d', mark)).toBe('setup ran\n');
		expect(start('a/b/c', mark)).toBe('setup ran\n');
	});

	it('leaves the lab alone when it holds an exercise the learner has not solved', () => {
		const mark = lab();
		// A new lab holds nothing.
		expect(start('a/b/c', mark, false, ['x/y/z'])).toBe('setup ran\n');
		writeFileSync(calls, '');
		// Opening another exercise would delete a/b/c: nothing runs, the script names it.
		expect(start('a/b/d', mark, false, ['x/y/z', 'a/b/c'])).toBe('a/b/c');
		expect(readFileSync(calls, 'utf8')).toBe('');
		expect(start('a/b/c', mark, false, ['a/b/d'])).toBe('');
		// The learner's own choice (fresh), or a/b/c solved meanwhile: the setup runs.
		expect(start('a/b/d', mark, true, ['a/b/c'])).toBe('setup ran\n');
		expect(readFileSync(calls, 'utf8')).toContain('delete namespace');
		expect(start('a/b/c', mark, false, ['x/y/z'])).toBe('setup ran\n');
		// An id from elsewhere that is not shell-safe is no pattern, and breaks no start.
		expect(start('a/b/d', mark, false, ["x'|*) echo injected; exit 0;; '"])).toBe(
			'setup ran\n'
		);
	});
});
