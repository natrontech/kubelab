import { describe, expect, it } from 'vitest';
import { limit } from './api.ts';

describe('limit', () => {
	it('allows max calls per minute, then answers 429, then forgives', () => {
		const t = 1_000_000;
		for (let i = 0; i < 3; i++) limit('u1', 'check', 3, t + i);
		expect(() => limit('u1', 'check', 3, t + 10)).toThrow(
			expect.objectContaining({ status: 429 })
		);
		expect(() => limit('u2', 'check', 3, t + 10)).not.toThrow();
		expect(() => limit('u1', 'check', 3, t + 60_001)).not.toThrow();
	});
});
