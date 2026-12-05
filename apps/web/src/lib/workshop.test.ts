import { describe, expect, it } from 'vitest';
import { awards, ranking, shortName, type Standing } from './workshop.ts';

const row = (name: string, s: Partial<Standing>): Standing => ({
	id: name,
	name,
	xp: 0,
	done: 0,
	clean: 0,
	pace: null,
	finished: null,
	...s
});

describe('ranking', () => {
	it('orders by XP, then exercises done, then speed, and leaves out who did nothing', () => {
		const rows = [
			row('Idle', {}),
			row('Slow', { xp: 50, done: 3, pace: 12 }),
			row('Fast', { xp: 50, done: 3, pace: 6 }),
			row('More', { xp: 50, done: 4, pace: 20 }),
			row('Top', { xp: 80, done: 2, pace: 9 })
		];
		expect(ranking(rows).map((r) => r.name)).toEqual(['Top', 'More', 'Fast', 'Slow']);
	});
});

describe('awards', () => {
	it('gives each award to its winner and skips awards nobody qualifies for', () => {
		const rows = [
			row('Ada', { xp: 90, done: 5, clean: 1, pace: 8, finished: 2_000 }),
			row('Bob', { xp: 60, done: 3, clean: 3, pace: 5, finished: 1_000 }),
			row('Cy', { xp: 20, done: 2, clean: 0, pace: 2 })
		];
		const got = Object.fromEntries(awards(rows).map((a) => [a.key, a.who.name]));
		// Cy is fastest but has fewer than three exercises.
		expect(got).toEqual({ top: 'Ada', first: 'Bob', fast: 'Bob', clean: 'Bob' });
		expect(awards([row('Idle', {})])).toEqual([]);
	});
});

describe('shortName', () => {
	it('keeps the first name and the last initial', () => {
		expect(shortName('Grace Brewster Hopper')).toBe('Grace H.');
		expect(shortName('  Ada ')).toBe('Ada');
	});
});
