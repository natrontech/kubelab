// Data for /admin/finance: customers and lab usage from our tables, money from
// Stripe, prices and platform servers from Hetzner. Stripe and Hetzner are read at
// most every 10 minutes for all admins: the page stays fast and far below their
// rate limits.
import type Stripe from 'stripe';
import { sql } from 'drizzle-orm';
import {
	HCLOUD_ENDPOINT,
	HCLOUD_LOCATION,
	HCLOUD_READ_TOKEN,
	HCLOUD_TYPES,
	STRIPE_SECRET_KEY
} from '$app/env/private';
import { cached } from '#lib/server/cache.ts';
import { db } from '#lib/server/db/index.ts';
import { stripe } from '#lib/server/billing.ts';
import { hourPack, plans } from '#lib/plans.ts';
import {
	HOUR,
	ledger,
	monthStart,
	mrr,
	type Money,
	type Recurring,
	type ServerPrice,
	type Txn
} from '#lib/finance.ts';

const TTL = 10 * 60_000;
/** The months the page shows: this one and the 11 before. */
export const MONTHS = 12;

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
					const keys = [
						plans.pass.stripe?.once ?? '',
						plans.week.stripe?.once ?? '',
						hourPack.stripe
					];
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

async function hcloud<T>(path: string): Promise<T> {
	const r = await fetch(`${HCLOUD_ENDPOINT}${path}`, {
		headers: { authorization: `Bearer ${HCLOUD_READ_TOKEN}` },
		signal: AbortSignal.timeout(10_000)
	});
	if (!r.ok) throw new Error(`Hetzner answered ${r.status} on ${path}.`);
	return (await r.json()) as T;
}

/** EUR in CHF: the ECB's reference rate of the last working day. */
const eurChf = () =>
	cached('ecb', 12 * HOUR, async () => {
		const r = await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', {
			signal: AbortSignal.timeout(10_000)
		});
		const xml = await r.text();
		const rate = Number(/currency='CHF' rate='([\d.]+)'/.exec(xml)?.[1]);
		if (!r.ok || !rate) throw new Error('The ECB sent no EUR to CHF rate.');
		return { rate, day: /time='([\d-]+)'/.exec(xml)?.[1] ?? '' };
	});

type HPrice = { location: string; price_hourly: { net: string }; price_monthly: { net: string } };
type HServer = {
	created: string;
	backup_window: string | null;
	labels: Record<string, string>;
	server_type: { name: string };
	location: { name: string };
};

export type Hetzner = {
	/** Hetzner's currency in CHF, and the ECB day of the rate. */
	rate: number;
	rateDay: string;
	/** Net prices per lab size (HCLOUD_TYPES, shared with the orchestrator). */
	sizes: Record<string, ServerPrice>;
	/** The servers of the token's project, learner VMs left out. */
	servers: ({ created: number; backupPercent: number } & ServerPrice)[];
};

/** Net prices from Hetzner's price list, and the platform servers. */
export const hetzner = async (): Promise<Source<Hetzner>> =>
	!HCLOUD_READ_TOKEN
		? { ok: false, reason: 'HCLOUD_READ_TOKEN is not set.' }
		: source(() =>
				cached('hetzner', TTL, async () => {
					const [{ pricing }, { servers }] = await Promise.all([
						hcloud<{
							pricing: {
								currency: string;
								server_backup: { percentage: string };
								server_types: { name: string; prices: HPrice[] }[];
							};
						}>('/pricing'),
						// ponytail: one page of 50; the platform project runs a handful.
						hcloud<{ servers: HServer[] }>('/servers?per_page=50')
					]);
					const price = (type: string, location: string): ServerPrice => {
						const p = pricing.server_types
							.find((t) => t.name === type)
							?.prices.find((x) => x.location === location);
						if (!p)
							throw new Error(`Hetzner lists no price for ${type} in ${location}.`);
						return { hourly: p.price_hourly.net, monthly: p.price_monthly.net };
					};
					const { rate, day } =
						pricing.currency === 'CHF' ? { rate: 1, day: '' } : await eurChf();
					const types = (HCLOUD_TYPES ?? '').split(',').flatMap((kv) => {
						const [size, type] = kv.split('=').map((x) => x.trim());
						return size && type ? [[size, price(type, HCLOUD_LOCATION)] as const] : [];
					});
					return {
						at: Date.now(),
						data: {
							rate,
							rateDay: day,
							sizes: Object.fromEntries(types),
							servers: servers
								// A token of the lab project would count learner VMs twice.
								.filter((s) => !s.labels['kubelab/vm'])
								.map((s) => ({
									created: Date.parse(s.created),
									backupPercent: s.backup_window
										? Number(pricing.server_backup.percentage)
										: 0,
									...price(s.server_type.name, s.location.name)
								}))
						}
					};
				})
			);

const iso = (t: number) => sql`${new Date(t).toISOString()}::timestamptz`;

/**
 * Learner VMs at Hetzner billed after `since`: from creation to the end of the paid
 * hour. The orchestrator deletes VM rows 90 days after the VM.
 */
export const labVms = async (since: number) =>
	(
		await db.execute<{ size: string; created: number; ended: number }>(sql`
			select size, (extract(epoch from created_at) * 1000)::float8 as created,
				(extract(epoch from greatest(paid_until, coalesce(deleted_at, now()))) * 1000)::float8 as ended
			from vm where provider = 'hetzner' and greatest(paid_until, coalesce(deleted_at, now())) > ${iso(since)}`)
	).map((r) => ({ ...r }));

/**
 * Lab hours of the last 30 days per plan, from who used a VM when. The plan is the
 * learner's plan now; a workshop lab counts as Workshop. A Week Pass lasts a week, so a
 * lab counts as Week when a Week Pass ran at its start.
 */
export const planUsage = async () =>
	(
		await db.execute<{ plan: string; hours: number; learners: number }>(sql`
			with a as (
				select va.user_id, va.started_at, e.workshop_id, extract(epoch from (coalesce(va.ended_at, now())
					- greatest(va.started_at, now() - interval '30 days'))) / 3600 as h
				from vm_assignment va left join environment e on e.id = va.environment_id
				where coalesce(va.ended_at, now()) > now() - interval '30 days'
			), live as (
				select * from subscription
				where status in ('active', 'trialing', 'paid', 'past_due') and current_period_end > now()
			)
			select case
				when a.workshop_id is not null then 'workshop'
				when exists (select 1 from live s join member m on m.organization_id = s.organization_id
					where s.plan = 'team' and m.user_id = a.user_id) then 'team'
				when exists (select 1 from live s where s.organization_id is null
					and s.user_id = a.user_id and s.plan = 'pro') then 'pro'
				when exists (select 1 from live s where s.organization_id is null
					and s.user_id = a.user_id and s.plan = 'pass') then 'pass'
				when exists (select 1 from subscription s where s.organization_id is null
					and s.user_id = a.user_id and s.plan = 'week' and s.status = 'paid'
					and a.started_at >= s.current_period_end - make_interval(days => ${plans.week.passDays ?? 0})
					and a.started_at < s.current_period_end) then 'week'
				else 'free' end as plan,
				sum(a.h)::float8 as hours, count(distinct a.user_id)::int as learners
			from a group by 1`)
	).map((r) => ({ ...r }));

/** One row per count: k is new, churned, packs or learners. */
type CountRow = { k: string; month: string; plan: string | null; n: number; seats: number };

/** Customers per plan now, and per UTC month: new, churned, packs sold, active learners. */
export async function customers() {
	const since = iso(monthStart(Date.now(), MONTHS - 1));
	const m = (col: string) => sql.raw(`to_char(${col} at time zone 'UTC', 'YYYY-MM')`);
	const [now, rows] = await Promise.all([
		db.execute<{ plan: string; n: number; seats: number }>(sql`
			select plan, count(*)::int as n, sum(seats)::int as seats from subscription
			where status in ('active', 'trialing', 'paid', 'past_due') and current_period_end > now()
				-- A pass bought ahead starts when the one before ends (planFor in lab.ts).
				and (plan not in ('pass', 'week') or current_period_end <= now() + make_interval(days =>
					case plan when 'week' then ${plans.week.passDays ?? 0}::int else ${plans.pass.passDays ?? 0}::int end))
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
