import { expect, test } from 'vitest';
import { DAY, inbox, wait } from './limit.ts';

test('the hit over the limit waits until the oldest hit leaves the window', () => {
	const t = 1_000_000_000;
	expect(wait('k', 2, undefined, t)).toBe(0);
	expect(wait('k', 2, undefined, t + 60_000)).toBe(0);
	expect(wait('k', 2, undefined, t + 120_000)).toBe(58);
	expect(wait('other', 2, undefined, t + 120_000)).toBe(0);
	expect(wait('k', 2, undefined, t + 3600_000)).toBe(0);
	expect(wait('day', 1, DAY, t)).toBe(0);
	expect(wait('day', 1, DAY, t + 2 * 3600_000)).toBe(22 * 60);
});

test('one inbox, one key: case, +tags, dots and a trailing dot do not count', () => {
	const key = inbox('ana@example.com');
	for (const v of [
		'Ana@Example.com',
		'ana+news@example.com',
		'a.n.a@example.com',
		'ana@example.com.'
	])
		expect(inbox(v)).toBe(key);
	expect(inbox('bob@example.com')).not.toBe(key);
	expect(inbox('a.na@googlemail.com')).toBe(inbox('ana@gmail.com'));
});
