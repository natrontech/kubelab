import { describe, expect, it } from 'vitest';
import { covers, tally } from './curriculum.ts';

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
