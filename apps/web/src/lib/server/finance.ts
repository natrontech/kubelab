// Data for /admin/finance: customers from our tables, money from Stripe.
// Stripe is read at most every 10 minutes for all admins: the page stays fast
// and far below Stripe's rate limits.
import type Stripe from 'stripe';
import { sql } from 'drizzle-orm';
import { STRIPE_SECRET_KEY } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { stripe } from '#lib/server/billing.ts';
import { hourPack, plans } from '#lib/plans.ts';
import { ledger, monthStart, mrr, type Money, type Recurring, type Txn } from '#lib/finance.ts';

const TTL = 10 * 60_000;
/** The months the page shows: this one and the 11 before. */
export const MONTHS = 12;

const cache = new Map<string, { at: number; value: Promise<unknown> }>();

/** One call per `ttl` for every admin. A failure is not kept, so the next load retries. */
function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < ttl) return hit.value as Promise<T>;
	const value = fn();
	cache.set(key, { at: Date.now(), value });
	value.catch(() => cache.delete(key));
	return value;
}

/** Either the data and when it was read, or why it is missing. */
export type Source<T> = { ok: true; at: number; data: T } | { ok: false; reason: string };

async function source<T>(fn: () => Promise<{ at: number; data: T }>): Promise<Source<T>> {
	try {
		return { ok: true, ...(await fn()) };
	} catch (e) {
		console.error('finance', e);
		return { ok: false, reason: e instanceof Error ? e.message : String(e) };
	}
}

const txn = (t: Stripe.BalanceTransaction): Txn => ({
	created: t.created,
	reporting_category: t.reporting_category,
	amount: t.amount,
	net: t.net,
	fee_details: t.fee_details.map((f) => ({ type: f.type, amount: f.amount }))
});

function recurring(s: Stripe.Subscription): Recurring[] {
	// ponytail: the first subscription-level discount; item discounts are not sold.
	const d = s.discounts[0];
	const coupon =
		typeof d === 'object' && typeof d.source.coupon === 'object' ? d.source.coupon : null;
	return s.items.data.flatMap((i) =>
		i.price.recurring && i.price.unit_amount !== null
			? [
					{
						plan: s.metadata?.plan || 'other',
						unit: i.price.unit_amount,
						quantity: i.quantity ?? 1,
						interval: i.price.recurring.interval,
						intervalCount: i.price.recurring.interval_count,
						percentOff: coupon?.percent_off,
						amountOff: coupon?.amount_off
					}
				]
			: []
	);
}

export type StripeMoney = {
	currency: string;
	months: [string, Money][];
	/** Per plan, in the smallest unit, incl. VAT. */
	mrr: Record<string, number>;
	/** One-time prices by lookup key. */
	prices: Record<string, number>;
};

/** Balance transactions of the last 12 months, live subscriptions and one-time prices. */
export const stripeMoney = async (): Promise<Source<StripeMoney>> =>
	!STRIPE_SECRET_KEY
		? { ok: false, reason: 'STRIPE_SECRET_KEY is not set.' }
		: source(() =>
				cached('stripe', TTL, async () => {
					const since = Math.floor(monthStart(Date.now(), MONTHS - 1) / 1000);
					const txns: Txn[] = [];
					let currency = 'chf';
					// ponytail: re-reads 12 months every 10 minutes; keep closed months if this gets slow.
					for await (const t of stripe().balanceTransactions.list({
						created: { gte: since },
						limit: 100
					})) {
						// ponytail: one settlement currency, CHF for KubeLab.
						currency = t.currency;
						txns.push(txn(t));
					}
					const subs: Recurring[] = [];
					for await (const s of stripe().subscriptions.list({
						status: 'active',
						limit: 100,
						expand: ['data.discounts.source.coupon']
					}))
						subs.push(...recurring(s));
					const keys = [plans.pass.stripe?.once ?? '', hourPack.stripe];
					const { data } = await stripe().prices.list({
						lookup_keys: keys,
						active: true,
						limit: 10
					});
					const prices: Record<string, number> = {};
					for (const p of data)
						if (p.lookup_key && p.unit_amount) prices[p.lookup_key] = p.unit_amount;
					return {
						at: Date.now(),
						data: { currency, months: [...ledger(txns)], mrr: mrr(subs), prices }
					};
				})
			);

/** One row per count: k is new, churned, packs or learners. */
type CountRow = { k: string; month: string; plan: string | null; n: number; seats: number };

/** Customers per plan now, and per UTC month: new, churned, packs sold, active learners. */
export async function customers() {
	const since = sql`${new Date(monthStart(Date.now(), MONTHS - 1)).toISOString()}::timestamptz`;
	const m = (col: string) => sql.raw(`to_char(${col} at time zone 'UTC', 'YYYY-MM')`);
	const [now, rows] = await Promise.all([
		db.execute<{ plan: string; n: number; seats: number }>(sql`
			select plan, count(*)::int as n, sum(seats)::int as seats from subscription
			where status in ('active', 'trialing', 'paid', 'past_due') and current_period_end > now()
				-- A pass bought ahead starts when the one before ends (planFor in lab.ts).
				and (plan <> 'pass' or current_period_end <= now() + make_interval(days => ${plans.pass.passDays ?? 90}))
			group by plan`),
		db.execute<CountRow>(sql`
			select 'new' as k, ${m('created_at')} as month, props->>'plan' as plan, count(*)::int as n,
				coalesce(sum((props->>'seats')::int), 0)::int as seats
			from event where name = 'upgrade' and created_at >= ${since} group by 2, 3
			union all
			-- ponytail: a plan churns in the month of its last update, which is the cancel.
			select 'churned', ${m('updated_at')}, plan, count(*)::int, sum(seats)::int
			from subscription where status = 'canceled' and plan in ('pro', 'team') and updated_at >= ${since}
			group by 2, 3
			union all
			select 'packs', ${m('bought_at')}, null, count(*)::int, 0
			from lab_pack where id not like 'referral:%' and bought_at >= ${since} group by 2
			union all
			select 'learners', ${m('requested_at')}, null, count(distinct user_id)::int, 0
			from environment where requested_at >= ${since} group by 2`)
	]);
	return { now: now.map((r) => ({ ...r })), rows: rows.map((r) => ({ ...r })) };
}
