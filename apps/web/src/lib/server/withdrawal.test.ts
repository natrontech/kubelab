import { describe, expect, it } from 'vitest';
import { planShare, refundFor, withdrawUntil } from './withdrawal.ts';

describe('withdrawal', () => {
	it('runs 14 days after the purchase day in any EU time zone, weekends to Monday', () => {
		// Thursday 31 Dec: the last day is Thursday 14 Jan, a day more for zones east of UTC.
		expect(withdrawUntil(new Date('2026-12-31T00:00:00Z')).toISOString()).toBe(
			'2027-01-16T04:00:00.000Z'
		);
		// Sunday 6 Dec 00:30 in Zurich: Sunday 20 Dec moves to Monday 21.
		expect(withdrawUntil(new Date('2026-12-05T23:30:00Z')).toISOString()).toBe(
			'2026-12-22T04:00:00.000Z'
		);
		// Saturday 5 Dec at noon: Saturday 19 Dec moves to Monday 21.
		expect(withdrawUntil(new Date('2026-12-05T11:00:00Z')).toISOString()).toBe(
			'2026-12-22T04:00:00.000Z'
		);
	});

	it('refunds the unused share, rounded down to the cent', () => {
		expect(refundFor(1000, 0, 0)).toBe(1000);
		expect(refundFor(1000, 0, 10 / 30)).toBe(666);
		expect(refundFor(1000, 0, 1)).toBe(0);
	});

	it('never refunds more than is left, nor a negative or broken share', () => {
		expect(refundFor(1000, 400, 0)).toBe(600);
		expect(refundFor(1000, 1000, 0)).toBe(0);
		expect(refundFor(1000, 0, -0.5)).toBe(1000);
		expect(refundFor(1000, 0, 2)).toBe(0);
		expect(refundFor(1000, 0, Number.NaN)).toBe(0);
		expect(refundFor(0, 0, 0)).toBe(0);
	});

	it('counts the time passed or the lab hours used, whichever is larger', () => {
		const day = 86_400_000;
		expect(planShare(10 * day, 30 * day, 0, 60)).toBeCloseTo(1 / 3);
		expect(planShare(2 * day, 30 * day, 3600, 60)).toBe(1);
		expect(planShare(1 * day, 365 * day, 3600, 60)).toBeCloseTo(1 / 12);
		expect(planShare(1 * day, 90 * day, 3600, 60)).toBeCloseTo(1 / 3);
		// A second pass that has not started yet: nothing used.
		expect(refundFor(1000, 0, planShare(-30 * day, 90 * day, 0, 60))).toBe(1000);
	});

	it('counts a Week Pass by its 7 days and its own 15 hours', () => {
		const day = 86_400_000;
		// 2 of 7 days, 1 of 15 hours: the time share.
		expect(planShare(2 * day, 7 * day, 60, 15)).toBeCloseTo(2 / 7);
		// Half a day, but 10 of 15 hours used: the hours share.
		expect(planShare(day / 2, 7 * day, 600, 15)).toBeCloseTo(2 / 3);
		expect(refundFor(700, 0, planShare(day / 2, 7 * day, 600, 15))).toBe(233);
	});
});
