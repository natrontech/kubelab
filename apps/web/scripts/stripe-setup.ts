// Creates what billing needs in a Stripe account: the five prices by lookup key,
// the customer portal (Team seat changes, cancel at period end) and the webhook
// endpoint. Safe to run again: it changes only what differs. Run it in test mode
// first, then in live mode (docs/runbooks/launch.md, "Accounts and keys"). Save
// the portal settings once in the Dashboard first: the script updates that default.
//
//   STRIPE_SECRET_KEY=sk_test_... ORIGIN=https://kubelab.ch WEBHOOK_SECRET_FILE=~/stripe-whsec.txt \
//     node scripts/stripe-setup.ts <pricing.json>
//
// Amounts come from pricing.json in the private ops repo, never from this repo.
// A changed amount gets a new price that takes over the lookup key; existing
// subscriptions keep their old price. The webhook signing secret exists only at
// creation: it goes to WEBHOOK_SECRET_FILE (mode 600), never to the terminal.
// Delete that file once the kubelab-web Secret holds it.
import { closeSync, openSync, readFileSync, rmSync, writeSync } from 'node:fs';
import Stripe from 'stripe';
import { hourPack, plans, type PlanId } from '../src/lib/plans.ts';

const [file] = process.argv.slice(2);
const key = process.env.STRIPE_SECRET_KEY ?? '';
const origin = (process.env.ORIGIN ?? '').replace(/\/$/, '');
if (!file || !key || !/^https?:\/\//.test(origin))
	throw new Error(
		'usage: STRIPE_SECRET_KEY=... ORIGIN=https://... node scripts/stripe-setup.ts <pricing.json>'
	);
// Any key that is not a test key counts as live, restricted rk_live_ keys too.
const live = !key.includes('_test_');
if (live && process.env.CONFIRM !== 'live')
	throw new Error('a live key: set CONFIRM=live, and only with the owner');
if (live && process.env.STRIPE_API_BASE)
	throw new Error('STRIPE_API_BASE points at a mock: unset it before using a live key');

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
		console.log(`ok       ${lk}`);
		continue;
	}
	await stripe.prices.create({
		product: (await product(productId, name)).id,
		unit_amount: unit,
		currency,
		lookup_key: lk,
		transfer_lookup_key: true,
		...(interval ? { recurring: { interval } } : {})
	});
	console.log(
		`${current ? 'changed ' : 'created '} ${lk}: ${amount} ${currency.toUpperCase()}${interval ? ` a ${interval}` : ''}`
	);
}

// Portal: invoices, payment method, cancel at period end (no refunds), and seat
// changes for Team. More seats are charged at once, so a seat added in March is not
// free until renewal. Fewer seats wait for the renewal: no credit for seats in use.
// Every active Team price is listed, so teams on an older price keep the seat flow.
const teamPrices = (
	await stripe.prices.list({ product: 'kubelab_team_seat', active: true, limit: 100 })
).data.map((p) => p.id);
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
		subscription_pause: { enabled: false },
		subscription_update: {
			enabled: true,
			default_allowed_updates: ['quantity'],
			proration_behavior: 'always_invoice',
			schedule_at_period_end: { conditions: [{ type: 'decreasing_item_amount' }] },
			products: [
				{
					product: 'kubelab_team_seat',
					prices: teamPrices,
					adjustable_quantity: {
						enabled: true,
						minimum: plans.team.minSeats ?? 1,
						maximum: 1000
					}
				}
			]
		}
	}
};
// The app opens portal sessions without a configuration id, so only the default counts.
const [config] = (await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 }))
	.data;
if (!config)
	throw new Error(
		'no default portal configuration: save the portal settings once in the Dashboard, then run again'
	);
await stripe.billingPortal.configurations.update(config.id, portal);
console.log('ok       customer portal');

// Webhook: the events billing-events.ts handles.
const url = `${origin}/api/stripe/webhook`;
const events: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
	'checkout.session.completed',
	'checkout.session.async_payment_succeeded',
	'customer.subscription.created',
	'customer.subscription.updated',
	'customer.subscription.deleted',
	'invoice.payment_failed',
	'charge.refunded',
	'charge.dispute.created'
];
const endpoint = (await stripe.webhookEndpoints.list({ limit: 100 })).data.find(
	(w) => w.url === url
);
if (endpoint) {
	await stripe.webhookEndpoints.update(endpoint.id, { enabled_events: events, disabled: false });
	console.log(`ok       webhook ${url}`);
	// The payload shape follows the endpoint's API version, which is set only at creation.
	if (endpoint.api_version !== Stripe.API_VERSION)
		console.log(
			`warning  the webhook sends API version ${endpoint.api_version ?? 'of the account default'}, the app reads ${Stripe.API_VERSION}: delete the endpoint in the Dashboard and run again`
		);
} else {
	const out = process.env.WEBHOOK_SECRET_FILE;
	if (!out) throw new Error('set WEBHOOK_SECRET_FILE: the webhook secret is shown only once');
	// Open the file first: a secret that cannot be stored must not be created.
	const fd = openSync(out, 'wx', 0o600); // never overwrite
	try {
		const w = await stripe.webhookEndpoints.create({
			url,
			enabled_events: events,
			api_version: Stripe.API_VERSION
		});
		writeSync(fd, `${w.secret}\n`);
	} catch (e) {
		rmSync(out, { force: true }); // never hide the message below
		throw new Error(
			`the webhook secret was not stored. If ${url} is listed in the Dashboard, delete that endpoint, then run again`,
			{ cause: e }
		);
	} finally {
		closeSync(fd);
	}
	console.log(`created  webhook ${url}; STRIPE_WEBHOOK_SECRET is in ${out}`);
}
