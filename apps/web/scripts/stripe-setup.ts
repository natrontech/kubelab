// Creates what billing needs in a Stripe account: the five prices by lookup key,
// the customer portal (Team seat changes, cancel at period end) and the webhook
// endpoint. Safe to run again: it changes only what differs. Run it in test mode
// first, then in live mode (docs/runbooks/launch.md, "Accounts and keys").
//
//   STRIPE_SECRET_KEY=sk_test_... ORIGIN=https://kubelab.ch WEBHOOK_SECRET_FILE=./whsec.txt \
//     node scripts/stripe-setup.ts <pricing.json>
//
// Amounts come from pricing.json in the private ops repo, never from this repo.
// A changed amount gets a new price that takes over the lookup key; existing
// subscriptions keep their old price. The webhook signing secret exists only at
// creation: it goes to WEBHOOK_SECRET_FILE (mode 600), never to the terminal.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import Stripe from 'stripe';
import { hourPack, plans, type PlanId } from '../src/lib/plans.ts';

const [file] = process.argv.slice(2);
const key = process.env.STRIPE_SECRET_KEY ?? '';
const origin = (process.env.ORIGIN ?? '').replace(/\/$/, '');
if (!file || !key || !/^https?:\/\//.test(origin))
	throw new Error(
		'usage: STRIPE_SECRET_KEY=... ORIGIN=https://... node scripts/stripe-setup.ts <pricing.json>'
	);
if (key.startsWith('sk_live_') && process.env.CONFIRM !== 'live')
	throw new Error('a live key: set CONFIRM=live, and only with the owner');

type Amounts = Record<string, Record<string, number | string>>;
const pricing = JSON.parse(readFileSync(file, 'utf8')) as Amounts;
const base = process.env.STRIPE_API_BASE ? new URL(process.env.STRIPE_API_BASE) : null;
const stripe = new Stripe(
	key,
	base
		? {
				host: base.hostname,
				port: base.port,
				protocol: base.protocol === 'http:' ? 'http' : 'https'
			}
		: {}
);

const lookup = (id: PlanId, field: 'monthly' | 'yearly' | 'once') => {
	const k = plans[id].stripe?.[field];
	if (!k) throw new Error(`plans.ts has no Stripe lookup key for ${id} ${field}`);
	return k;
};
// [lookup key, product id, product name, pricing.json plan and field, interval]
const wanted: [string, string, string, string, string, 'month' | 'year' | null][] = [
	[lookup('pro', 'monthly'), 'kubelab_pro', 'KubeLab Pro', 'pro', 'monthly', 'month'],
	[lookup('pro', 'yearly'), 'kubelab_pro', 'KubeLab Pro', 'pro', 'yearly', 'year'],
	[lookup('pass', 'once'), 'kubelab_exam_pass', 'KubeLab Exam Pass', 'pass', 'once', null],
	[
		lookup('team', 'yearly'),
		'kubelab_team_seat',
		'KubeLab Team, per seat',
		'team',
		'yearly',
		'year'
	],
	[hourPack.stripe, 'kubelab_hours', `KubeLab ${hourPack.hours} lab hours`, 'hours', 'once', null]
];

async function product(id: string, name: string) {
	try {
		return await stripe.products.retrieve(id);
	} catch (e) {
		if ((e as { statusCode?: number }).statusCode !== 404) throw e;
		return stripe.products.create({ id, name });
	}
}

const priceIds: Record<string, string> = {};
for (const [lk, productId, name, planId, field, interval] of wanted) {
	const amount = Number(pricing[planId]?.[field]);
	const currency = String(pricing[planId]?.currency ?? '').toLowerCase();
	if (!(amount > 0) || !currency)
		throw new Error(`pricing.json has no ${planId}.${field} with a currency`);
	const unit = Math.round(amount * 100);
	const [current] = (await stripe.prices.list({ lookup_keys: [lk], active: true, limit: 1 }))
		.data;
	if (
		current &&
		current.unit_amount === unit &&
		current.currency === currency &&
		(current.recurring?.interval ?? null) === interval
	) {
		priceIds[lk] = current.id;
		console.log(`ok       ${lk}`);
		continue;
	}
	const p = await stripe.prices.create({
		product: (await product(productId, name)).id,
		unit_amount: unit,
		currency,
		lookup_key: lk,
		transfer_lookup_key: true,
		...(interval ? { recurring: { interval } } : {})
	});
	priceIds[lk] = p.id;
	console.log(
		`${current ? 'changed ' : 'created '} ${lk}: ${amount} ${currency.toUpperCase()}${interval ? ` a ${interval}` : ''}`
	);
}

// Portal: invoices, payment method, cancel at period end (no refunds), and seat
// changes for Team, charged at once so a seat added in March is not free until renewal.
const team = lookup('team', 'yearly');
const portal: Stripe.BillingPortal.ConfigurationUpdateParams = {
	business_profile: {
		privacy_policy_url: `${origin}/legal/privacy`,
		terms_of_service_url: `${origin}/legal/terms`
	},
	default_return_url: `${origin}/app/settings/billing`,
	features: {
		invoice_history: { enabled: true },
		payment_method_update: { enabled: true },
		customer_update: { enabled: true, allowed_updates: ['email', 'address', 'tax_id'] },
		subscription_cancel: { enabled: true, mode: 'at_period_end' },
		subscription_update: {
			enabled: true,
			default_allowed_updates: ['quantity'],
			proration_behavior: 'always_invoice',
			products: [{ product: 'kubelab_team_seat', prices: [priceIds[team]] }]
		}
	}
};
const [config] = (await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 }))
	.data;
if (config) await stripe.billingPortal.configurations.update(config.id, portal);
else
	await stripe.billingPortal.configurations.create(
		portal as Stripe.BillingPortal.ConfigurationCreateParams
	);
console.log('ok       customer portal');

// Webhook: the events billing-events.ts handles.
const url = `${origin}/api/stripe/webhook`;
const events: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
	'checkout.session.completed',
	'checkout.session.async_payment_succeeded',
	'customer.subscription.created',
	'customer.subscription.updated',
	'customer.subscription.deleted',
	'invoice.payment_failed'
];
const endpoint = (await stripe.webhookEndpoints.list({ limit: 100 })).data.find(
	(w) => w.url === url
);
if (endpoint) {
	await stripe.webhookEndpoints.update(endpoint.id, { enabled_events: events });
	console.log(`ok       webhook ${url}`);
} else {
	const out = process.env.WEBHOOK_SECRET_FILE;
	if (!out || existsSync(out))
		throw new Error(
			'set WEBHOOK_SECRET_FILE to a new file: the webhook secret is shown only once'
		);
	const w = await stripe.webhookEndpoints.create({ url, enabled_events: events });
	writeFileSync(out, `${w.secret}\n`, { mode: 0o600, flag: 'wx' }); // never overwrite
	console.log(`created  webhook ${url}; STRIPE_WEBHOOK_SECRET is in ${out}`);
}
