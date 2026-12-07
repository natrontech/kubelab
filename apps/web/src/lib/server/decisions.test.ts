import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';

// Parallel branches each took the next free number, so "ADR 0014" meant two documents.
test('every architecture decision has a number of its own', () => {
	const numbers = readdirSync('../../docs/decisions')
		.filter((f) => /^\d{4}-.+\.md$/.test(f))
		.map((f) => f.slice(0, 4));
	expect(numbers.filter((n, i) => numbers.indexOf(n) !== i)).toEqual([]);
});
