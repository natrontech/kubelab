import { describe, expect, it } from 'vitest';
import { planShare, refundFor, withdrawUntil } from './withdrawal.ts';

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

	it('counts the time passed or the lab hours used, whichever is larger', () => {
		const day = 86_400_000;
		expect(planShare(10 * day, 30 * day, 0, 60)).toBeCloseTo(1 / 3);
		expect(planShare(2 * day, 30 * day, 3600, 60)).toBe(1);
		expect(planShare(1 * day, 365 * day, 3600, 60)).toBeCloseTo(1 / 12);
		expect(planShare(1 * day, 90 * day, 3600, 60)).toBeCloseTo(1 / 3);
		// A second pass that has not started yet: nothing used.
		expect(refundFor(4900, 0, planShare(-30 * day, 90 * day, 0, 60))).toBe(4900);
	});
});
