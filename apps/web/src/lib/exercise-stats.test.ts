import { expect, test } from 'vitest';
import { statsLine } from './exercise-stats.ts';

test('the stats line names only what happened', () => {
	expect(
		statsLine({ minutes: 12, checks: 3, failed: 2, hints: 1, solution: false, resets: 1 })
	).toBe('Solved in 12 min · 3 checks, 2 failed · 1 hint · 1 reset');
	expect(
		statsLine({ minutes: null, checks: 1, failed: 0, hints: 0, solution: true, resets: 0 })
	).toBe('1 check · solution viewed');
	// Solved before check runs were kept: no "0 checks".
	expect(
		statsLine({ minutes: 9, checks: 0, failed: 0, hints: 0, solution: false, resets: 0 })
	).toBe('Solved in 9 min');
	expect(
		statsLine({ minutes: 0, checks: 2, failed: 1, hints: 3, solution: false, resets: 2 })
	).toBe('Solved in under a minute · 2 checks, 1 failed · 3 hints · 2 resets');
});
