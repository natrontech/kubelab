import { describe, expect, it } from 'vitest';
import { earnedXp, streakFromDays } from '#lib/streak-xp.ts';

describe('earnedXp', () => {
	it('gives full XP without help', () => expect(earnedXp(30, 0, false)).toBe(30));
	it('costs 20% per hint, floor 30%', () => {
		expect(earnedXp(30, 1, false)).toBe(24);
		expect(earnedXp(30, 5, false)).toBe(9);
	});
	it('gives nothing after the solution', () => expect(earnedXp(30, 0, true)).toBe(0));
});

describe('streakFromDays', () => {
	const today = new Date('2027-01-10T12:00:00Z');
	it('counts back from today', () =>
		expect(streakFromDays(['2027-01-10', '2027-01-09', '2027-01-07'], today)).toBe(2));
	it('keeps a streak alive until the day ends', () =>
		expect(streakFromDays(['2027-01-09', '2027-01-08'], today)).toBe(2));
	it('is zero after a missed day', () => expect(streakFromDays(['2027-01-08'], today)).toBe(0));
});
