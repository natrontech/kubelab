import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent, renderExercise, type Exercise } from '#lib/server/content.ts';
import { checkSpec } from '#lib/server/task.ts';
import {
	clock,
	crossedMark,
	draw,
	examById,
	examPool,
	exams,
	GRACE_MS,
	phase,
	rng,
	score,
	taskScore
} from './exams.ts';

const courses = loadContent(resolve(import.meta.dirname, '../../../../content'));
const pool = Array.from({ length: 30 }, (_, i) => `ex-${String(i).padStart(2, '0')}`);

describe('draw', () => {
	it('is the same for the same seed', () =>
		expect(draw(pool, 10, 42)).toEqual(draw([...pool].reverse(), 10, 42)));
	it('differs between seeds', () => expect(draw(pool, 10, 1)).not.toEqual(draw(pool, 10, 2)));
	it('picks distinct tasks from the pool', () => {
		const got = draw(pool, 10, 7);
		expect(got).toHaveLength(10);
		expect(new Set(got).size).toBe(10);
		for (const id of got) expect(pool).toContain(id);
	});
	it('stops at the pool size', () => expect(draw(pool.slice(0, 3), 10, 7)).toHaveLength(3));
	it('reaches every task over many seeds', () => {
		const seen = new Set<string>();
		for (let s = 0; s < 200; s++) for (const id of draw(pool, 5, s)) seen.add(id);
		expect(seen.size).toBe(pool.length);
	});
	it('stays in [0, 1)', () => {
		const next = rng(123);
		const xs = Array.from({ length: 1000 }, next);
		expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
		expect(Math.max(...xs)).toBeLessThan(1);
	});
});

describe('phase', () => {
	const deadlineAt = new Date('2027-01-10T12:00:00Z');
	const at = (ms: number) => deadlineAt.getTime() + ms;
	it('runs until the deadline', () => {
		expect(phase({ state: 'active', deadlineAt }, at(-1))).toBe('running');
		expect(phase({ state: 'active', deadlineAt }, at(0))).toBe('grace');
	});
	it('takes late checks during the grace period only', () => {
		expect(phase({ state: 'active', deadlineAt }, at(GRACE_MS))).toBe('grace');
		expect(phase({ state: 'active', deadlineAt }, at(GRACE_MS + 1))).toBe('over');
	});
	it('is done once settled, whatever the clock says', () => {
		expect(phase({ state: 'finished', deadlineAt }, at(-60_000))).toBe('done');
		expect(phase({ state: 'expired', deadlineAt }, at(GRACE_MS + 1))).toBe('done');
	});
});

describe('score', () => {
	it('weighs every task the same', () =>
		expect(
			score([
				{ checksPassed: 1, checksTotal: 1 },
				{ checksPassed: 1, checksTotal: 4 }
			])
		).toBe(62));
	it('rounds down, so 2 of 3 is 66', () =>
		expect(
			score([
				{ checksPassed: 2, checksTotal: 2 },
				{ checksPassed: 2, checksTotal: 2 },
				{ checksPassed: 0, checksTotal: 2 }
			])
		).toBe(66));
	it('counts unchecked tasks as 0', () =>
		expect(
			score([
				{ checksPassed: 3, checksTotal: 3 },
				{ checksPassed: 0, checksTotal: 0 }
			])
		).toBe(50));
	it('is 0 without tasks and 100 when all pass', () => {
		expect(score([])).toBe(0);
		expect(score([{ checksPassed: 2, checksTotal: 2 }])).toBe(100);
	});
	it('avoids float drift at the pass mark', () =>
		expect(
			score(
				Array.from({ length: 50 }, (_, i) => ({
					checksPassed: i < 33 ? 1 : 0,
					checksTotal: 1
				}))
			)
		).toBe(66));
});

describe('taskScore', () => {
	// find-the-miner: delete the Deployment and report the PID; leave the other apps running.
	const guards = ['staging-running', 'prod-running'];
	const run = (...passed: string[]) =>
		taskScore(
			['miner-deleted', 'staging-running', 'prod-running', 'report'].map((id) => ({
				id,
				passed: passed.includes(id)
			})),
			guards
		);
	it('scores a blank task 0', () => expect(run()).toEqual({ checksPassed: 0, checksTotal: 4 }));
	it('scores 0 when only the guards pass', () =>
		expect(run('staging-running', 'prod-running')).toEqual({
			checksPassed: 0,
			checksTotal: 4
		}));
	it('counts the guards once another check passes', () =>
		expect(run('miner-deleted', 'staging-running', 'prod-running')).toEqual({
			checksPassed: 3,
			checksTotal: 4
		}));
	it('scores a solved task 100', () =>
		expect(score([run('miner-deleted', 'staging-running', 'prod-running', 'report')])).toBe(
			100
		));
	it('keeps six solved and four blank tasks under the pass mark', () => {
		const solved = run('miner-deleted', 'staging-running', 'prod-running', 'report');
		const blank = run('staging-running', 'prod-running');
		expect(score([...Array(6).fill(solved), ...Array(4).fill(blank)])).toBe(60);
	});
	it('counts every passing check of a task without guards', () =>
		expect(
			taskScore(
				[
					{ id: 'a', passed: true },
					{ id: 'b', passed: false }
				],
				[]
			)
		).toEqual({ checksPassed: 1, checksTotal: 2 }));
});

describe('countdown', () => {
	it('formats minutes and seconds', () => {
		expect(clock(3_600_000)).toBe('60:00');
		expect(clock(61_500)).toBe('1:02');
		expect(clock(-5)).toBe('0:00');
	});
	it('announces a mark once, when it is crossed', () => {
		expect(crossedMark(5 * 60_000 + 500, 5 * 60_000 - 500)).toBe(5);
		expect(crossedMark(5 * 60_000 - 500, 5 * 60_000 - 1500)).toBeNull();
		expect(crossedMark(40 * 60_000, 39 * 60_000)).toBeNull();
	});
});

// Every task's setup runs at the start of an attempt and the learner moves between
// tasks freely, so no two exercises in a pool may touch the same namespace, file or
// cluster-wide object. This reads the scripts the way a reviewer would; it finds
// overlaps, and the exclude list in exams.ts resolves them.
const NAME = '([a-z][a-z0-9-]*[a-z0-9])';
const NAMESPACE = [
	new RegExp(`^\\s*namespace:\\s*["']?${NAME}`, 'gm'),
	new RegExp(`(?:\\s-n|--namespace)[ =]["']?${NAME}`, 'g'),
	new RegExp(`\\bns=["']?${NAME}`, 'g'),
	new RegExp(`\\b(?:create|delete) namespace ${NAME}`, 'g'),
	new RegExp(`\\bnamespace/${NAME}`, 'g')
];
const CLUSTER =
	/\b(persistentvolume|pv|crds?|customresourcedefinitions?|clusterroles?|clusterrolebindings?|storageclass(?:es)?|ingressclass(?:es)?|priorityclass(?:es)?)\b/gi;

function footprint(e: Exercise) {
	const keys = new Set<string>();
	// Tasks render per attempt: read several renderings, and every value a
	// namespace parameter can take.
	const text = 'abcdefgh'
		.split('')
		.map((seed) => {
			const r = renderExercise(e, seed);
			return [r.setup, r.solutionScript, JSON.stringify(checkSpec(e.task!, r.params))].join(
				'\n'
			);
		})
		.join('\n');
	for (const n of e.task?.namespaces ?? []) {
		const p = e.task!.params[/^\{\{\s*(\w+)\s*\}\}$/.exec(n)?.[1] ?? ''];
		if (p && 'pick' in p) for (const v of p.pick) keys.add(`namespace ${v}`);
		else if (!n.includes('{{')) keys.add(`namespace ${n}`);
	}
	for (const re of NAMESPACE) for (const m of text.matchAll(re)) keys.add(`namespace ${m[1]}`);
	for (const m of text.matchAll(/~\/exercise\/([\w.-]+)/g)) keys.add(`file ~/exercise/${m[1]}`);
	for (const m of text.matchAll(CLUSTER)) keys.add(`cluster-wide ${m[1].toLowerCase()}`);
	return keys;
}

describe.each(exams)('the $title pool', (def) => {
	const ids = examPool(def, courses);
	const byId = new Map(courses.flatMap((c) => c.exercises).map((e) => [e.id, e]));

	it('has enough tasks and only known exercises', () => {
		expect(ids.length).toBeGreaterThanOrEqual(def.tasks * 2);
		for (const id of def.exclude) expect(byId.has(id), id).toBe(true);
		expect(examById(def.id)).toBe(def);
	});

	it('runs on one topology', () =>
		expect(new Set(ids.map((id) => byId.get(id)!.topology)).size).toBe(1));

	it('has no two tasks that collide', () => {
		const owner = new Map<string, string>();
		const clashes: string[] = [];
		for (const id of ids)
			for (const k of footprint(byId.get(id)!)) {
				const other = owner.get(k);
				if (other && !def.shared?.includes(k)) clashes.push(`${k}: ${other} and ${id}`);
				else owner.set(k, id);
			}
		expect(clashes).toEqual([]);
	});

	it('gives each task checks and a fair time budget', () => {
		for (const id of ids) {
			const e = byId.get(id)!;
			expect(e.checks.length, id).toBeGreaterThan(0);
			expect(e.minutes, id).toBeLessThanOrEqual(def.minutes / 3);
		}
	});
});

describe('exams', () => {
	it('come in the order of their courses', () => {
		const first = exams.map((e) => courses.findIndex((c) => c.track === e.track));
		expect(first).not.toContain(-1);
		expect(first).toEqual([...first].sort((a, b) => a - b));
	});
});
