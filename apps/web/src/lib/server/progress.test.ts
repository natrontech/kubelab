import { describe, expect, it } from 'vitest';
import { daysIn, earnedXp, streakFromDays } from '#lib/streak-xp.ts';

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

describe('daysIn', () => {
	const at = [
		new Date('2026-12-16T18:00:00Z'),
		new Date('2026-12-16T19:00:00Z'),
		new Date('2026-12-17T08:00:00Z')
	];
	// Asia/Calcutta is a legacy name the production Postgres does not know (UTC+5:30).
	it('counts days in the learner zone', () =>
		expect(daysIn(at, 'Asia/Calcutta')).toEqual(['2026-12-16', '2026-12-17']));
	it('splits at midnight there, not in UTC', () =>
		expect(daysIn([new Date('2026-12-16T18:45:00Z')], 'Asia/Calcutta')).toEqual([
			'2026-12-17'
		]));
	it('keeps each day once', () =>
		expect(daysIn(at, 'UTC')).toEqual(['2026-12-16', '2026-12-17']));
});
