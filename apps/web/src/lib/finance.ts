// Money math for /admin/finance. Stripe amounts are in Rappen (integers). Hetzner
// prices are decimal strings in EUR; costs are summed in millionths and rounded
// to cents once per line, then converted to Rappen.

export const HOUR = 3_600_000;

/** UTC month key, "2026-12". */
export const monthOf = (t: number) => new Date(t).toISOString().slice(0, 7);

/** Start of the UTC month `back` months before the one holding `t`. */
export const monthStart = (t: number, back = 0) => {
	const d = new Date(t);
	return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1);
};

/** Hours started from `from` until before `t`: Hetzner bills every started hour. */
const starts = (from: number, t: number) => Math.max(0, Math.ceil((t - from) / HOUR));

/**
 * Billed hours of a server that existed from `from` to `to`, counting the hours that
 * start in [a, b). Hours run from the server's creation, so an hour across a month
 * end counts once, in the month it started.
 */
export const billedHours = (from: number, to: number, a: number, b: number) =>
	Math.max(0, starts(from, Math.min(to, b)) - starts(from, Math.max(from, a)));

/** "0.0119000000" EUR as millionths of a euro. */
export const micros = (price: string) => Math.round(Number(price) * 1e6);

/** Millionths to cents, half up. */
export const cents = (m: number) => Math.round(m / 1e4);

/** Cents in one currency to the smallest unit of another (EUR cents to Rappen). */
export const convert = (c: number, rate: number) => Math.round(c * rate);

export type ServerPrice = { hourly: string; monthly: string };

/** A platform server's cost in a month: started hours, capped at the monthly price, plus backups. */
export function serverCents(
	s: { created: number; backupPercent: number } & ServerPrice,
	month: number,
	now: number
) {
	const h = billedHours(s.created, now, month, monthStart(month, -1));
	const base = Math.min(h * micros(s.hourly), micros(s.monthly));
	return cents(base * (1 + s.backupPercent / 100));
}

/** The part of a balance transaction this page reads. */
export type Txn = {
	created: number;
	reporting_category: string;
	amount: number;
	net: number;
	fee_details: { type: string; amount: number }[];
};
export type Money = { gross: number; refunds: number; fees: number; tax: number; net: number };

const REFUNDS = ['refund', 'refund_failure', 'dispute', 'dispute_reversal'];
// Money moving between our balances and bank, not revenue or cost.
const MOVES = [
	'payout',
	'payout_reversal',
	'transfer',
	'transfer_reversal',
	'topup',
	'topup_reversal'
];

/**
 * Per month: gross (what customers paid, incl. VAT), refunds and disputes, Stripe and
 * Managed Payments fees, tax withheld by Managed Payments, and net. Under Managed
 * Payments a charge's fee holds the withheld tax: fee_details splits it out.
 * gross - refunds - fees - tax = net, the sum of the transactions' net.
 */
export function ledger(txns: Txn[]) {
	const out = new Map<string, Money>();
	for (const t of txns) {
		if (MOVES.includes(t.reporting_category)) continue;
		const key = monthOf(t.created * 1000);
		const m = out.get(key) ?? { gross: 0, refunds: 0, fees: 0, tax: 0, net: 0 };
		if (t.reporting_category === 'charge') m.gross += t.amount;
		else if (REFUNDS.includes(t.reporting_category)) m.refunds -= t.amount;
		// Fees billed on their own (a dispute fee, a monthly charge) and anything else.
		else m.fees -= t.amount;
		for (const f of t.fee_details) {
			if (f.type === 'withheld_tax') m.tax += f.amount;
			else m.fees += f.amount;
		}
		m.net += t.net;
		out.set(key, m);
	}
	return out;
}

export type Recurring = {
	plan: string;
	/** Price per unit in Rappen, incl. VAT. */
	unit: number;
	quantity: number;
	/** day, week, month or year. */
	interval: string;
	intervalCount: number;
	percentOff?: number | null;
	amountOff?: number | null;
};

const MONTHS: Record<string, number> = { day: 12 / 365, week: 12 / 52, month: 1, year: 12 };

/** Monthly recurring revenue per plan in Rappen, incl. VAT, after discounts. */
export function mrr(subs: Recurring[]) {
	const out: Record<string, number> = {};
	for (const s of subs) {
		let total = s.unit * s.quantity;
		if (s.percentOff) total *= 1 - s.percentOff / 100;
		if (s.amountOff) total = Math.max(0, total - s.amountOff);
		out[s.plan] = (out[s.plan] ?? 0) + total / ((MONTHS[s.interval] ?? 1) * s.intervalCount);
	}
	for (const k in out) out[k] = Math.round(out[k]);
	return out;
}
