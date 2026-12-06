import { describe, expect, it } from 'vitest';
import { endOf, planEnd } from './cancel.ts';

const d = (s: string) => new Date(s);

describe('endOf', () => {
	it('ends a monthly plan at the end of its paid month, the 31st clamped like Stripe', () => {
		expect(endOf(d('2026-01-31T10:00:00Z'), 1, d('2026-02-10T00:00:00Z'))).toEqual(
			d('2026-02-28T10:00:00Z')
		);
	});
	it('ends a yearly plan in its first year at the end of the year', () => {
		expect(endOf(d('2026-03-15T08:00:00Z'), 12, d('2026-06-01T00:00:00Z'))).toEqual(
			d('2027-03-15T08:00:00Z')
		);
	});
	it('ends a renewed yearly plan at the end of the current month of its year', () => {
		expect(endOf(d('2025-03-15T08:00:00Z'), 1, d('2026-06-20T00:00:00Z'))).toEqual(
			d('2026-07-15T08:00:00Z')
		);
	});
	it('takes the first end on or after a wanted date', () => {
		expect(endOf(d('2026-03-15T08:00:00Z'), 12, d('2027-05-01T00:00:00Z'))).toEqual(
			d('2028-03-15T08:00:00Z')
		);
		expect(endOf(d('2026-03-15T08:00:00Z'), 1, d('2026-05-15T08:00:00Z'))).toEqual(
			d('2026-05-15T08:00:00Z')
		);
	});
	it('gives up on a broken anchor instead of looping', () => {
		expect(() => endOf(new Date(Number.NaN), 1, new Date())).toThrow();
	});
	it('keeps a leap day anchor on the last day of February', () => {
		expect(endOf(d('2024-02-29T12:00:00Z'), 12, d('2024-03-01T00:00:00Z'))).toEqual(
			d('2025-02-28T12:00:00Z')
		);
	});
});

describe('planEnd', () => {
	const start = d('2026-03-15T08:00:00Z');
	const pro = { anchor: start, start, yearly: true, team: false };
	it('keeps a yearly Pro plan for its whole first year', () => {
		const periodEnd = d('2027-03-15T08:00:00Z');
		expect(planEnd({ ...pro, periodEnd }, d('2026-06-01T00:00:00Z'))).toEqual({
			end: periodEnd,
			months: 0
		});
	});
	it('ends a yearly Pro plan with a month after its first year, also before the renewal', () => {
		const periodEnd = d('2027-03-15T08:00:00Z');
		expect(planEnd({ ...pro, periodEnd }, d('2027-04-20T00:00:00Z'))).toEqual({
			end: d('2027-05-15T08:00:00Z'),
			months: 0
		});
	});
	it('gives back the months paid after the end in a renewed year', () => {
		const periodEnd = d('2028-03-15T08:00:00Z');
		expect(planEnd({ ...pro, periodEnd }, d('2027-06-20T00:00:00Z'))).toEqual({
			end: d('2027-07-15T08:00:00Z'),
			months: 8
		});
	});
	it('ends Team with a paid year', () => {
		const periodEnd = d('2027-03-15T08:00:00Z');
		expect(planEnd({ ...pro, team: true, periodEnd }, d('2027-04-01T00:00:00Z'))).toEqual({
			end: d('2028-03-15T08:00:00Z'),
			months: 0
		});
	});
	it('ends monthly Pro with its paid month', () => {
		const periodEnd = d('2026-04-15T08:00:00Z');
		expect(planEnd({ ...pro, yearly: false, periodEnd }, d('2026-04-01T00:00:00Z'))).toEqual({
			end: periodEnd,
			months: 0
		});
	});
});
