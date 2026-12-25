import { describe, expect, it } from 'vitest';
import { ALSO_DAYS, nextIn, onDay, pickNext, plan, type Progress } from './next-step.ts';
import { steps } from './path.ts';

const course = (id: string, after: string[], n: number) => ({
	id,
	title: id,
	after,
	exercises: Array.from({ length: n }, (_, i) => ({ id: `${id}/${i + 1}` }))
});
const path = [
	course('linux', [], 3),
	course('containers', ['linux'], 2),
	course('k8s', ['containers'], 4),
	course('advanced', ['k8s'], 2),
	course('admin', ['advanced'], 2),
	course('security', ['advanced'], 2)
];
const now = new Date('2026-12-08T12:00:00Z');
const day = (d: number) => new Date(now.getTime() - d * 86_400_000);
type Row = [string, { completedAt: Date | null; startedAt: Date }];
const solve = (id: string, d = 5): Row => [id, { completedAt: day(d), startedAt: day(d) }];
const open = (id: string, d = 1): Row => [id, { completedAt: null, startedAt: day(d) }];
const all = { open: () => true, start: 'k8s', now };
const ids = (r: ReturnType<typeof pickNext>) => [r.pick?.id, r.pick?.why.kind, r.also?.id];

describe('pickNext', () => {
	it('starts a new learner at the start course, and a peek ahead waits beside it', () => {
		const p: Progress = new Map([open('admin/2')]);
		expect(ids(pickNext(path, p, all))).toEqual(['k8s/1', 'start', 'admin/2']);
	});

	it('continues the course with the latest solve, not the newest peek', () => {
		const p: Progress = new Map([
			solve('linux/1', 9),
			solve('k8s/1', 4),
			solve('k8s/2', 3),
			open('k8s/3', 2),
			open('admin/2', 1)
		]);
		const r = pickNext(path, p, all);
		expect(ids(r)).toEqual(['k8s/3', 'started', 'admin/2']);
		expect(r.pick?.why).toEqual({ kind: 'started', at: day(2) });
	});

	it('says "next in the course" when nothing in it is open', () => {
		const p: Progress = new Map([solve('k8s/1'), solve('k8s/2')]);
		expect(ids(pickNext(path, p, all))).toEqual(['k8s/3', 'course', undefined]);
	});

	it('moves to the course that follows a finished one', () => {
		const p: Progress = new Map([solve('linux/1'), solve('linux/2'), solve('linux/3')]);
		const r = pickNext(path, p, all);
		expect(ids(r)).toEqual(['containers/1', 'path', undefined]);
		expect(r.pick?.why).toEqual({ kind: 'path', after: 'linux' });
	});

	it('follows the running lab', () => {
		const p: Progress = new Map([solve('k8s/1'), open('admin/2')]);
		expect(ids(pickNext(path, p, { ...all, running: 'admin/2' }))).toEqual([
			'admin/2',
			'running',
			undefined
		]);
	});

	it('never offers a course the plan does not open', () => {
		const p: Progress = new Map([open('admin/2')]);
		const free = {
			...all,
			open: (c: { id: string }) => ['linux', 'containers', 'k8s'].includes(c.id)
		};
		expect(ids(pickNext(path, p, free))).toEqual(['k8s/1', 'start', undefined]);
	});

	it('does not claim a finished course when the last one is only closed', () => {
		const p: Progress = new Map([solve('admin/1')]);
		const free = { ...all, open: (c: { id: string }) => c.id !== 'admin' };
		expect(ids(pickNext(path, p, free))).toEqual(['k8s/1', 'first', undefined]);
	});

	it(`forgets a peek after ${ALSO_DAYS} days`, () => {
		const p: Progress = new Map([open('admin/2', ALSO_DAYS + 1)]);
		expect(pickNext(path, p, all).also).toBeNull();
	});

	it('has nothing to offer when every course is done', () => {
		const p: Progress = new Map(path.flatMap((c) => c.exercises.map((e) => solve(e.id))));
		expect(pickNext(path, p, all)).toEqual({ pick: null, also: null });
	});
});

describe('nextIn', () => {
	it('prefers the exercise left open most recently over the first unsolved', () => {
		const p: Progress = new Map([open('k8s/3', 3), open('k8s/4', 1)]);
		expect(nextIn(path[2], p).id).toBe('k8s/4');
	});
	it('marks a first unsolved exercise the plan shuts as locked, and skips a shut started one', () => {
		// Narrowed Free: k8s/1 and k8s/2 open, k8s/3 on are behind the wall.
		const may = (id: string) => ['k8s/1', 'k8s/2'].includes(id);
		const p: Progress = new Map([solve('k8s/1'), solve('k8s/2'), open('k8s/4', 1)]);
		expect(nextIn(path[2], p, may)).toEqual({ id: 'k8s/3', at: null, locked: true });
		expect(nextIn(path[2], new Map([solve('k8s/1')]), may)).toMatchObject({
			id: 'k8s/2',
			locked: false
		});
	});
});

describe('pickNext with a locked next exercise', () => {
	const opens = (_c: unknown, id: string) =>
		!id.startsWith('k8s/') || ['k8s/1', 'k8s/2'].includes(id);
	it('picks the course and marks the wall instead of linking past it', () => {
		const p: Progress = new Map([solve('k8s/1', 2), solve('k8s/2', 1)]);
		const r = pickNext(path, p, { ...all, opens });
		expect(r.pick).toMatchObject({ id: 'k8s/3', locked: true, why: { kind: 'course' } });
	});
	it('never runs a shut exercise as the running one, nor offers it beside the card', () => {
		const p: Progress = new Map([solve('k8s/1', 2), open('k8s/3', 1)]);
		const r = pickNext(path, p, { ...all, opens, running: 'k8s/3' });
		expect(r.pick).toMatchObject({ id: 'k8s/2', locked: false });
		expect(r.also).toBeNull();
	});
});

it('onDay names today and yesterday in UTC, older days by date', () => {
	const now = new Date('2026-12-08T00:30:00Z');
	expect(onDay('2026-12-08T00:10:00Z', now)).toBe('today');
	expect(onDay('2026-12-07T23:50:00Z', now)).toBe('yesterday');
	expect(onDay('2026-12-06T12:00:00Z', now)).toBe('on Dec 6');
});

describe('a goal', () => {
	const tracked = path.map((c) => ({
		...c,
		track: { k8s: 'ckad', advanced: 'cka', admin: 'cka', security: 'cks' }[c.id] ?? null
	}));
	const step = steps(tracked);
	const of = (g: Parameters<typeof plan>[1]) => plan(tracked, g, step).map((c) => c.id);

	it('plans the track and the tracked courses before it, basics apart', () => {
		expect(of('ckad')).toEqual(['k8s']);
		expect(of('cka')).toEqual(['k8s', 'advanced', 'admin']);
		expect(of('cks')).toEqual(['k8s', 'advanced', 'security']);
		expect(of('basics')).toEqual(['linux', 'containers']);
	});

	it('goes to the first unfinished course of the plan, not the path', () => {
		const p: Progress = new Map([...path[0].exercises.map((e) => solve(e.id))]);
		const k8s = path[2].exercises.map((e) => solve(e.id, 2));
		expect(ids(pickNext(path, new Map([...p, ...k8s]), { ...all, plan: of('cks') }))).toEqual([
			'advanced/1',
			'goal',
			undefined
		]);
		// Linux basics done, the CKA plan starts with Kubernetes, not Containers.
		expect(ids(pickNext(path, p, { ...all, plan: of('cka') }))[0]).toBe('k8s/1');
	});

	it('keeps the course in the plan the learner is working in', () => {
		const p: Progress = new Map([solve('advanced/1', 1), solve('k8s/1', 3)]);
		expect(ids(pickNext(path, p, { ...all, plan: of('cka') }))).toEqual([
			'advanced/2',
			'course',
			undefined
		]);
	});
});
