// Creates what billing needs in a Stripe account: the products, the five prices by
// lookup key, two customer portal configurations (billing, Team seat changes) and
// the webhook endpoint. Safe to run again: it changes only what differs. Run it in test mode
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
// Name, description and unit show in Checkout, the portal and on invoices.
// The tax code ("training, web-based self-study") decides the VAT and makes the products
// eligible for Managed Payments.
const tax_code = 'txcd_20060058';
const products: (Stripe.ProductCreateParams & { id: string; tax_code: string })[] = [
	{ id: 'kubelab_pro', name: 'KubeLab Pro', description: plans.pro.tagline, tax_code },
	{
		id: 'kubelab_exam_pass',
		name: 'KubeLab Exam Pass',
		description: plans.pass.tagline,
		tax_code
	},
	{
		id: 'kubelab_week',
		name: 'KubeLab Week Pass',
		description: plans.week.tagline,
		tax_code
	},
	{
		id: 'kubelab_team_seat',
		name: 'KubeLab Team',
		description: plans.team.tagline,
		unit_label: 'seat',
		tax_code
	},
	{
		id: 'kubelab_hours',
		name: `KubeLab ${hourPack.hours} lab hours`,
		description: `Extra lab hours on a paid plan, valid for ${hourPack.days} days.`,
		tax_code
	}
];
for (const p of products) {
	const current = await stripe.products.retrieve(p.id).catch((e) => {
		if ((e as { statusCode?: number }).statusCode !== 404) throw e;
		return null;
	});
	if (!current) {
		await stripe.products.create(p);
		console.log(`created  product ${p.id}`);
	} else if (
		current.name !== p.name ||
		current.description !== p.description ||
		(current.unit_label ?? undefined) !== p.unit_label ||
		(typeof current.tax_code === 'string' ? current.tax_code : current.tax_code?.id) !==
			p.tax_code ||
		!current.active
	) {
		const { id, ...fields } = p;
		await stripe.products.update(id, { ...fields, active: true });
		console.log(`changed  product ${id}`);
	} else console.log(`ok       product ${p.id}`);
}

// [lookup key, product id, pricing.json plan and field, interval]
const wanted: [string, string, string, string, 'month' | 'year' | null][] = [
	[lookup('pro', 'monthly'), 'kubelab_pro', 'pro', 'monthly', 'month'],
	[lookup('pro', 'yearly'), 'kubelab_pro', 'pro', 'yearly', 'year'],
	[lookup('pass', 'once'), 'kubelab_exam_pass', 'pass', 'once', null],
	[lookup('week', 'once'), 'kubelab_week', 'week', 'once', null],
	[lookup('team', 'yearly'), 'kubelab_team_seat', 'team', 'yearly', 'year'],
	[hourPack.stripe, 'kubelab_hours', 'hours', 'once', null]
];

for (const [lk, productId, planId, field, interval] of wanted) {
	// The Week Pass is optional: without its price the app hides it (weekForSale in marketing.ts).
	if (planId === 'week' && !pricing.week) {
		console.log(`skipped  ${lk}: pricing.json has no week`);
		continue;
	}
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
		current.tax_behavior === 'inclusive' &&
		(current.recurring?.interval ?? null) === interval
	) {
		console.log(`ok       ${lk}`);
		continue;
	}
	await stripe.prices.create({
		product: productId,
		unit_amount: unit,
		currency,
		lookup_key: lk,
		transfer_lookup_key: true,
		// Our prices include VAT. Unset, Managed Payments adds VAT on top of the shown price.
		tax_behavior: 'inclusive',
		...(interval ? { recurring: { interval } } : {})
	});
	// Running subscriptions keep an archived price. Checkout and the seat portal take only active ones.
	if (current) await stripe.prices.update(current.id, { active: false });
	console.log(
		`${current ? 'changed ' : 'created '} ${lk}: ${amount} ${currency.toUpperCase()}${interval ? ` a ${interval}` : ''}`
	);
}

// Portal: invoices, payment method, billing details and cancel at period end (no
// refunds). The default configuration allows no plan changes: Stripe would let a
// Pro subscription switch to any listed price, Team seats included.
const business_profile = {
	headline: 'Manage your KubeLab plan, invoices and payment method.',
	privacy_policy_url: `${origin}/legal/privacy`,
	terms_of_service_url: `${origin}/legal/terms`
};
const features: Stripe.BillingPortal.ConfigurationCreateParams.Features = {
	invoice_history: { enabled: true },
	payment_method_update: { enabled: true },
	customer_update: { enabled: true, allowed_updates: ['name', 'email', 'address', 'tax_id'] },
	subscription_cancel: { enabled: true, mode: 'at_period_end' },
	subscription_update: { enabled: false }
};
// The app opens portal sessions without a configuration id, so the default counts.
const [config] = (await stripe.billingPortal.configurations.list({ is_default: true, limit: 1 }))
	.data;
if (!config)
	throw new Error(
		'no default portal configuration: save the portal settings once in the Dashboard, then run again'
	);
await stripe.billingPortal.configurations.update(config.id, {
	business_profile,
	default_return_url: `${origin}/app/settings/billing`,
	features
});
console.log('ok       customer portal');

// Seat changes: a second configuration, only for the Team page's seat flow (billing.ts
// finds it by metadata). More seats are charged at once, so a seat added in March is
// not free until renewal. Fewer seats wait for the renewal: no credit for seats in use.
// Only the current Team price is active: Stripe takes one price per interval here.
// ponytail: a team on an archived price gets no seat flow; list its price here if one exists.
const teamPrices = (
	await stripe.prices.list({ product: 'kubelab_team_seat', active: true, limit: 100 })
).data.map((p) => p.id);
const seatConfig: Stripe.BillingPortal.ConfigurationCreateParams = {
	business_profile: { ...business_profile, headline: 'Change the seats of your KubeLab team.' },
	default_return_url: `${origin}/app/settings/team`,
	metadata: { kubelab: 'team_seats' },
	features: {
		...features,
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
const seats = (
	await stripe.billingPortal.configurations.list({ active: true, limit: 100 })
).data.find((c) => c.metadata?.kubelab === 'team_seats');
if (seats) await stripe.billingPortal.configurations.update(seats.id, seatConfig);
else await stripe.billingPortal.configurations.create(seatConfig);
console.log(`${seats ? 'ok      ' : 'created '} portal for seat changes`);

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
	'charge.dispute.created',
	'charge.dispute.closed'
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
