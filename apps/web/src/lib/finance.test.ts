import { describe, expect, it } from 'vitest';
import {
	billedHours,
	cents,
	convert,
	ledger,
	micros,
	monthOf,
	monthStart,
	mrr,
	serverCents,
	type Txn
} from './finance.ts';

// Obviously fake prices and amounts.
const at = (s: string) => Date.parse(s);
const ALL = [0, Infinity] as const;

describe('billedHours', () => {
	it('counts every started hour', () => {
		const from = at('2026-12-01T10:00:00Z');
		expect(billedHours(from, from + 60_000, ...ALL)).toBe(1);
		expect(billedHours(from, from + 3_600_000, ...ALL)).toBe(1);
		expect(billedHours(from, from + 3_660_000, ...ALL)).toBe(2);
		expect(billedHours(from, from, ...ALL)).toBe(0);
	});

	it('counts an hour across a month end once, in the month it started', () => {
		const from = at('2026-12-31T23:30:00Z');
		const to = at('2027-01-01T01:10:00Z');
		const jan = at('2027-01-01T00:00:00Z');
		expect(billedHours(from, to, ...ALL)).toBe(2);
		expect(billedHours(from, to, 0, jan)).toBe(1);
		expect(billedHours(from, to, jan, Infinity)).toBe(1);
	});

	it('is zero outside the window', () => {
		const from = at('2026-11-10T08:00:00Z');
		expect(billedHours(from, from + 7_200_000, at('2026-12-01T00:00:00Z'), Infinity)).toBe(0);
	});
});

describe('months', () => {
	it('keys and starts are UTC', () => {
		expect(monthOf(at('2026-12-31T23:59:59Z'))).toBe('2026-12');
		expect(monthStart(at('2026-12-15T12:00:00Z'))).toBe(at('2026-12-01T00:00:00Z'));
		expect(monthStart(at('2026-01-15T12:00:00Z'), 1)).toBe(at('2025-12-01T00:00:00Z'));
		expect(monthStart(at('2026-12-15T12:00:00Z'), -1)).toBe(at('2027-01-01T00:00:00Z'));
	});
});

describe('money', () => {
	it('sums prices in millionths and rounds to cents half up', () => {
		expect(micros('1.0000000000')).toBe(1_000_000);
		expect(micros('0.0050000000')).toBe(5_000);
		expect(cents(micros('0.0050000000'))).toBe(1);
		expect(cents(micros('0.0049000000'))).toBe(0);
		// Three hours at 0.1234: 0.3702, so 37 cents, not 3 times 12.
		expect(cents(3 * micros('0.1234000000'))).toBe(37);
	});

	it('converts cents to Rappen', () => {
		expect(convert(1000, 0.5)).toBe(500);
		expect(convert(3, 0.5)).toBe(2);
	});

	it('caps a server at its monthly price and adds backups', () => {
		const dec = at('2026-12-01T00:00:00Z');
		const s = { hourly: '1.0000000000', monthly: '100.0000000000', backupPercent: 0 };
		const now = at('2026-12-02T00:00:00Z');
		expect(serverCents({ ...s, created: dec }, dec, now)).toBe(2400);
		expect(serverCents({ ...s, created: dec }, dec, at('2026-12-20T00:00:00Z'))).toBe(10_000);
		expect(serverCents({ ...s, created: dec, backupPercent: 50 }, dec, now)).toBe(3600);
		// Created the month before: December starts at its first hour.
		expect(serverCents({ ...s, created: at('2026-11-30T23:30:00Z') }, dec, now)).toBe(2400);
	});
});

const txn = (
	day: string,
	reporting_category: string,
	amount: number,
	fees: [string, number][] = []
): Txn => {
	const fee = fees.reduce((a, [, n]) => a + n, 0);
	return {
		created: at(`${day}T12:00:00Z`) / 1000,
		reporting_category,
		amount,
		net: amount - fee,
		fee_details: fees.map(([type, amount]) => ({ type, amount }))
	};
};

describe('ledger', () => {
	const txns = [
		txn('2026-12-02', 'charge', 1000, [
			['stripe_fee', 50],
			['withheld_tax', 70]
		]),
		txn('2026-12-03', 'refund', -400, [['withheld_tax', -28]]),
		txn('2026-12-04', 'dispute', -1000, [['stripe_fee', 200]]),
		txn('2026-12-05', 'fee', -300),
		txn('2026-12-06', 'payout', -5000),
		txn('2027-01-02', 'charge', 2000, [['stripe_fee', 100]])
	];

	it('splits gross, refunds, fees, withheld tax and net per month', () => {
		const m = ledger(txns);
		expect([...m.keys()]).toEqual(['2026-12', '2027-01']);
		expect(m.get('2026-12')).toEqual({
			gross: 1000,
			refunds: 1400,
			fees: 550,
			tax: 42,
			net: -992
		});
		expect(m.get('2027-01')).toEqual({ gross: 2000, refunds: 0, fees: 100, tax: 0, net: 1900 });
	});

	it('adds up to the net of the transactions', () => {
		for (const m of ledger(txns).values())
			expect(m.gross - m.refunds - m.fees - m.tax).toBe(m.net);
	});
});

describe('mrr', () => {
	it('spreads intervals over months, counts seats and discounts', () => {
		expect(
			mrr([
				{ plan: 'pro', unit: 1000, quantity: 1, interval: 'month', intervalCount: 1 },
				{ plan: 'pro', unit: 12_000, quantity: 1, interval: 'year', intervalCount: 1 },
				{
					plan: 'pro',
					unit: 1000,
					quantity: 1,
					interval: 'month',
					intervalCount: 1,
					percentOff: 50
				},
				{ plan: 'team', unit: 1200, quantity: 5, interval: 'year', intervalCount: 1 },
				{
					plan: 'team',
					unit: 1200,
					quantity: 5,
					interval: 'year',
					intervalCount: 1,
					amountOff: 6000
				}
			])
		).toEqual({ pro: 2500, team: 500 });
	});
});
