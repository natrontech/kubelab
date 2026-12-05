import { describe, expect, it } from 'vitest';
import { contentRow } from './content-status.ts';

describe('contentRow', () => {
	it('has no rates without data', () => {
		const r = contentRow('a', 'A');
		expect([r.completion, r.pass, r.reasons]).toEqual([null, null, []]);
	});

	it('flags low completion and low pass rates once the sample is big enough', () => {
		const r = contentRow('a', 'A', { started: 10, completed: 3, runs: 12, passing: 2 });
		expect(r.completion).toBe(0.3);
		expect(r.reasons).toEqual(['few finish', 'checks rarely pass']);
	});

	it('stays quiet on small samples', () => {
		const r = contentRow('a', 'A', { started: 4, completed: 0, runs: 4, passing: 0 });
		expect(r.reasons).toEqual([]);
	});
});
