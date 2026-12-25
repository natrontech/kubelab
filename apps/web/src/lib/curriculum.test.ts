import { describe, expect, it } from 'vitest';
import { covers, practiced, tally } from './curriculum.ts';

describe('covers', () => {
	it('matches a concept or one below it, never a prefix of a word', () => {
		expect(covers(['k8s.pv'], ['k8s.pv'])).toBe(true);
		expect(covers(['k8s.pod.logs'], ['k8s.pod'])).toBe(true);
		expect(covers(['k8s.pvc'], ['k8s.pv'])).toBe(false);
		expect(covers([], ['k8s.pv'])).toBe(false);
	});
});

describe('tally', () => {
	it('counts competencies with an exercise', () => {
		const ex = [{ id: 'a', title: 'A' }];
		expect(
			tally([
				{
					name: 'd',
					weight: 50,
					competencies: [
						{ name: 'x', exercises: ex },
						{ name: 'y', exercises: [] }
					]
				},
				{ name: 'e', weight: 50, competencies: [{ name: 'z', exercises: ex }] }
			])
		).toEqual({ covered: 2, total: 3 });
	});
});

describe('practiced', () => {
	it('counts a topic once one solved exercise covers it, heaviest domain first', () => {
		const ex = (id: string) => [{ id, title: id }];
		const domains = [
			{ name: 'light', weight: 20, competencies: [{ name: 'x', exercises: ex('a') }] },
			{
				name: 'heavy',
				weight: 30,
				competencies: [
					{ name: 'y', exercises: [...ex('a'), ...ex('b')] },
					{ name: 'z', exercises: [...ex('b'), ...ex('c')] },
					{ name: 'none', exercises: [] }
				]
			}
		];
		// b solves y and z; a is open in light; "none" has no exercise and is not counted.
		expect(practiced(domains, (id) => id === 'b')).toEqual([
			{ name: 'heavy', weight: 30, done: 2, total: 2, uncovered: 1, next: null },
			{ name: 'light', weight: 20, done: 0, total: 1, uncovered: 0, next: 'a' }
		]);
	});
	it('links a missing topic only to an exercise the plan opens', () => {
		const domains = [
			{
				name: 'd',
				weight: 10,
				competencies: [
					{ name: 'x', exercises: [{ id: 'shut', title: '' }] },
					{ name: 'y', exercises: [{ id: 'open', title: '' }] }
				]
			}
		];
		const may = (id: string) => id === 'open';
		expect(practiced(domains, () => false, may)[0].next).toBe('open');
		expect(
			practiced(
				domains,
				() => false,
				() => false
			)[0].next
		).toBeNull();
	});
});
