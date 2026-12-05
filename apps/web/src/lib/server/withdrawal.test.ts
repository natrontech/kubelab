import { describe, expect, it } from 'vitest';
import { refundFor, withdrawUntil } from './withdrawal.ts';

describe('withdrawal', () => {
	it('runs 14 days after the purchase day, until midnight UTC', () => {
		expect(withdrawUntil(new Date('2026-12-05T23:59:00Z')).toISOString()).toBe(
			'2026-12-20T00:00:00.000Z'
		);
		expect(withdrawUntil(new Date('2026-12-31T00:00:00Z')).toISOString()).toBe(
			'2027-01-15T00:00:00.000Z'
		);
	});

	it('refunds the unused share, rounded down to the cent', () => {
		expect(refundFor(1900, 0, 0)).toBe(1900);
		expect(refundFor(1900, 0, 10 / 30)).toBe(1266);
		expect(refundFor(1900, 0, 1)).toBe(0);
	});

	it('never refunds more than is left, nor a negative or broken share', () => {
		expect(refundFor(1900, 1000, 0)).toBe(900);
		expect(refundFor(1900, 1900, 0)).toBe(0);
		expect(refundFor(1900, 0, -0.5)).toBe(1900);
		expect(refundFor(1900, 0, 2)).toBe(0);
		expect(refundFor(1900, 0, Number.NaN)).toBe(0);
		expect(refundFor(0, 0, 0)).toBe(0);
	});
});
