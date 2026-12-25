// Stripe: checkout, customer portal, invoices and webhooks.
// Entitlements come only from webhooks (billing-events.ts maps them).
import Stripe from 'stripe';
import { json } from '@sveltejs/kit';
import {
	and,
	desc,
	eq,
	gt,
	gte,
	inArray,
	isNotNull,
	isNull,
	lt,
	lte,
	max,
	ne,
	notLike,
	or,
	sql,
	type SQLWrapper
} from 'drizzle-orm';
import {
	ORIGIN,
	STRIPE_API_BASE,
	STRIPE_MANAGED_PAYMENTS,
	STRIPE_SECRET_KEY,
	STRIPE_WEBHOOK_SECRET,
	SUPPORT_ADDRESS
} from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import {
	event,
	labPack,
	member,
	organization,
	stripeEvent,
	subscription,
	user
} from '#lib/server/db/schema.ts';
import { auth } from '#lib/server/auth.ts';
import { hourPack, isPass, packsPerMonth, passLoss, plans, type PlanId } from '#lib/plans.ts';
import {
	changeFromEvent,
	purchaseOf,
	passEnd,
	unrecordedPacks,
	weekRefusal,
	type Change
} from '#lib/server/billing-events.ts';
import {
	mayBuyPacks,
	packsBoughtThisMonth,
	planFor,
	stopEnv,
	weekRefunded
} from '#lib/server/lab.ts';
import { weekForSale } from '#lib/server/marketing.ts';
import { clampWorkshops } from '#lib/server/workshop.ts';
import { takeBackCertificates } from '#lib/server/progress.ts';

export class BillingError extends Error {}

type Buyer = { id: string; email: string; name: string; locale?: unknown };
export type Paid = 'pro' | 'pass' | 'week' | 'team' | 'hours';
export type Interval = 'month' | 'year';

/** Statuses that still bill or grant access. */
const LIVE = ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paid'];
/** Stripe subscription statuses that grant access, as planFor counts them. */
const ACCESS = ['active', 'trialing', 'past_due'];

let client: Stripe | undefined;
export function stripe() {
	if (!STRIPE_SECRET_KEY) throw new BillingError('Billing is not set up yet.');
	if (!client) {
		const base = STRIPE_API_BASE ? new URL(STRIPE_API_BASE) : null;
		// Short: a checkout waits on these calls while the learner looks at a spinner.
		client = new Stripe(STRIPE_SECRET_KEY, {
			timeout: 10_000,
			maxNetworkRetries: 1,
			...(base && {
				host: base.hostname,
				port: base.port,
				protocol: base.protocol === 'http:' ? 'http' : 'https'
			})
		});
	}
	return client;
}

/** JSON response; billing problems become a message the UI can show. */
export async function billingJson<T>(fn: () => Promise<T>) {
	try {
		return json(await fn());
	} catch (e) {
		if (e instanceof BillingError) return json({ message: e.message }, { status: 409 });
		console.error('stripe', e);
		return json(
			{ message: `Stripe did not answer. Try again or write to ${SUPPORT_ADDRESS}.` },
			{ status: 502 }
		);
	}
}

async function priceId(lookupKey: string) {
	const { data } = await stripe().prices.list({
		lookup_keys: [lookupKey],
		active: true,
		limit: 1
	});
	if (!data[0]) throw new BillingError('This plan is not for sale yet.');
	return data[0].id;
}

/** The customer from an earlier purchase, if any. */
export async function customerOf(userId: string) {
	const [row] = await db
		.select({ c: subscription.stripeCustomerId })
		.from(subscription)
		.where(eq(subscription.userId, userId))
		.orderBy(desc(subscription.updatedAt))
		.limit(1);
	if (row) return row.c;
	// A team member who bought hour packs has no subscription row.
	const [pack] = await db
		.select({ c: labPack.customer })
		.from(labPack)
		.where(and(eq(labPack.userId, userId), isNotNull(labPack.customer)))
		.orderBy(desc(labPack.boughtAt))
		.limit(1);
	return pack?.c ?? null;
}

async function customerFor(u: Buyer) {
	const known = await customerOf(u.id);
	if (known) return known;
	// An abandoned checkout leaves a customer without a subscription row.
	const found = await stripe().customers.search({ query: `metadata['user_id']:'${u.id}'` });
	if (found.data[0]) return found.data[0].id;
	const c = await stripe().customers.create(
		{ email: u.email, name: u.name, metadata: { user_id: u.id } },
		{ idempotencyKey: `customer-${u.id}` }
	);
	return c.id;
}

/** The first organization the user owns. */
export async function ownedOrg(userId: string) {
	const [m] = await db
		.select({ id: member.organizationId })
		.from(member)
		.where(and(eq(member.userId, userId), eq(member.role, 'owner')))
		.orderBy(member.createdAt)
		.limit(1);
	return m?.id ?? null;
}

async function teamOrgFor(u: Buyer) {
	const own = await ownedOrg(u.id);
	if (own) return own;
	// ponytail: the org exists before payment; an abandoned checkout leaves an empty team.
	const org = await auth.api.createOrganization({
		body: {
			name: `${u.name || 'My'} team`.slice(0, 80),
			slug: `team-${crypto.randomUUID().slice(0, 8)}`,
			userId: u.id
		}
	});
	if (!org) throw new BillingError('Could not create your team.');
	return org.id;
}

/** A live subscription for the same plan (not passes), to avoid paying twice. */
export async function liveSub(plan: 'pro' | 'team', userId: string, orgId?: string) {
	const [s] = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				eq(subscription.plan, plan),
				inArray(subscription.status, LIVE),
				gt(subscription.currentPeriodEnd, new Date()),
				orgId ? eq(subscription.organizationId, orgId) : eq(subscription.userId, userId)
			)
		)
		.limit(1);
	return s ?? null;
}

// Checkout offers the card the customer already pays with ('limited' is how
// Stripe saves the card of a subscription or a one-time payment).
const reuseCards: Stripe.Checkout.SessionCreateParams.SavedPaymentMethodOptions = {
	allow_redisplay_filters: ['always', 'limited']
};

/**
 * Managed Payments: Link (a Stripe company) sells as merchant of record and handles VAT.
 * Checkout then refuses custom text, so /app/checkout asks for the start at once.
 */
function sold(params: Stripe.Checkout.SessionCreateParams) {
	if (!STRIPE_MANAGED_PAYMENTS) return params;
	// Stripe lists these as unavailable with Managed Payments: Link asks for saved cards,
	// the business name, address and tax ID itself.
	const p = { ...params, managed_payments: { enabled: true } };
	delete p.saved_payment_method_options;
	delete p.tax_id_collection;
	delete p.customer_update;
	return p;
}

/** Stripe's pages in the learner's app language, not the browser's. */
const lang = (u: Pick<Buyer, 'locale'>) => (u.locale === 'de' ? ('de' as const) : ('en' as const));

/** A required box for our terms (the account's terms URL), in the buyer's language. */
const termsBox = (u: Buyer) => ({
	locale: lang(u),
	consent_collection: { terms_of_service: 'required' as const }
});

/**
 * Pro, the pass and hour packs need the learner's request to start at once, ticked on
 * /app/checkout: a withdrawal within 14 days then refunds only what they did not use
 * (withdrawal.ts). The time goes on the session and the purchase as evidence.
 * Teams buy as businesses and have no withdrawal right.
 */
function startedAt(startNow: boolean) {
	if (!startNow) throw new BillingError('Tick the box to start at once, then continue.');
	return new Date().toISOString();
}

// ponytail: in-process like limit(), one web replica; a database lock if the app scales out.
// A database lock would hold a connection for as long as Stripe takes.
const opening = new Set<string>();

/** One checkout opens per user at a time, so two tabs cannot both pass the checks. */
async function oneCheckout<T>(userId: string, fn: () => Promise<T>) {
	if (opening.has(userId))
		throw new BillingError('A checkout is already opening. Try again in a moment.');
	opening.add(userId);
	try {
		return await fn();
	} finally {
		opening.delete(userId);
	}
}

/** One open checkout per customer: an older one paid later would bill twice or overlap. */
async function expireOpen(customer: string) {
	for await (const s of stripe().checkout.sessions.list({ customer, status: 'open', limit: 100 }))
		await stripe().checkout.sessions.expire(s.id);
}

/** This month's paid hour packs that no checkout event has recorded yet. */
async function packsInFlight(customer: string, userId: string) {
	const now = new Date();
	// A checkout opened before the month starts (it lives 31 minutes) can be paid in it.
	const since = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) / 1000 - 31 * 60;
	const done: Stripe.Checkout.Session[] = [];
	for await (const s of stripe().checkout.sessions.list({
		customer,
		status: 'complete',
		created: { gte: since },
		limit: 100
	}))
		done.push(s);
	if (!done.length) return 0;
	const rows = await db
		.select({ id: labPack.id })
		.from(labPack)
		.where(
			inArray(
				labPack.id,
				done.map((s) => s.id)
			)
		);
	return unrecordedPacks(done, new Set(rows.map((r) => r.id)), userId);
}

/**
 * A paid Exam Pass that no checkout event has recorded yet. Stripe retries a webhook for up
 * to 3 days: a Week Pass bought meanwhile would run out unused under it.
 */
async function passInFlight(customer: string) {
	const ids: string[] = [];
	for await (const s of stripe().checkout.sessions.list({
		customer,
		status: 'complete',
		created: { gte: Math.floor(Date.now() / 1000) - 3 * 86_400 },
		limit: 100
	}))
		if (s.metadata?.plan === 'pass' && s.payment_status !== 'unpaid') ids.push(`pass_${s.id}`);
	if (!ids.length) return false;
	const rows = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(inArray(subscription.id, ids));
	return rows.length < ids.length;
}

/** An hour pack, valid for hourPack.days, only on a plan that has one. */
async function hoursCheckout(u: Buyer, startNow: boolean) {
	const { plan } = await planFor(u.id);
	if (!mayBuyPacks(plan.id))
		throw new BillingError(
			plan.id !== 'free'
				? 'Hour packs are not sold on this plan.'
				: // After a refunded Week Pass, checkout refuses another one: offer Pro.
					(await weekRefunded(u.id))
					? `Hour packs are not sold on ${plan.name}. ${plans.pro.name} includes ${plans.pro.hours} lab hours every month.`
					: `Hour packs are not sold on ${plan.name}. A ${plans.week.name} gives you ${plans.week.hours} lab hours and every course for ${plans.week.passDays} days.`
		);
	const most = packsPerMonth(plan.id);
	const now = new Date();
	const start_now = startedAt(startNow);
	const customer = await customerFor(u);
	const back = `${ORIGIN}/app/settings/billing`;
	// Parallel requests must not all pass the cap before any checkout exists.
	const session = await oneCheckout(u.id, async () => {
		// Stripe first: a pack recorded between the two reads then counts twice, never zero times.
		const inFlight = await packsInFlight(customer, u.id);
		if ((await packsBoughtThisMonth(u.id)) + inFlight >= most)
			throw new BillingError(
				plan.once
					? `You added ${most * hourPack.hours} hours this month, the most we sell on ${plan.name}. Pro includes ${plans.pro.hours} hours every month.`
					: `You added ${most * hourPack.hours} hours this month, the most we sell. Write to ${SUPPORT_ADDRESS} if you need more.`
			);
		// The cap above holds even with several tabs.
		await expireOpen(customer);
		return stripe().checkout.sessions.create(
			sold({
				mode: 'payment',
				customer,
				client_reference_id: u.id,
				line_items: [{ price: await priceId(hourPack.stripe), quantity: 1 }],
				// No promotion codes: a workshop or launch code must not make packs cheaper.
				metadata: { user_id: u.id, plan: 'hours', start_now },
				invoice_creation: { enabled: true },
				saved_payment_method_options: reuseCards,
				// Stripe's shortest expiry is 30 minutes after creation; 31 covers the calls before it.
				// A session paid much later could land on another plan.
				expires_at: Math.floor(now.getTime() / 1000) + 31 * 60,
				...termsBox(u),
				// The page waits for a pack bought since. No session id: the URL reaches Plausible.
				success_url: `${back}?checkout=done&plan=hours&since=${Math.floor(now.getTime() / 1000)}`,
				cancel_url: `${back}?checkout=canceled`
			})
		);
	});
	if (!session.url) throw new BillingError('Checkout did not open.');
	return session.url;
}

const passUnderPro = 'Pro already includes everything in Exam Pass. Buy the pass once Pro ends.';

/** Stripe Checkout URL. Prices are looked up by key; the amount never comes from the client. */
export async function checkout(
	u: Buyer,
	plan: Paid,
	interval: Interval = 'year',
	seats = 0,
	startNow = false
) {
	if (plan === 'hours') return hoursCheckout(u, startNow);
	const p = plans[plan];
	const key = isPass(plan)
		? p.stripe?.once
		: interval === 'month'
			? p.stripe?.monthly
			: p.stripe?.yearly;
	// The Week Pass is hidden until it has a price (marketing.ts): a stale link must not sell it.
	if (plan === 'week' && !weekForSale()) throw new BillingError('This plan is not for sale yet.');
	if (!key) throw new BillingError(`${p.name} is not sold ${interval}ly.`);

	const metadata: Record<string, string> = { user_id: u.id, plan };
	let quantity = 1;
	if (plan === 'team') {
		quantity = Math.min(1000, Math.max(p.minSeats ?? 1, Math.floor(seats) || 0));
		metadata.organization_id = await teamOrgFor(u);
		if (await liveSub('team', u.id, metadata.organization_id))
			throw new BillingError('Your team already has a plan. Change seats under Team.');
		// Team includes Pro for the buyer: their own Pro stops renewing once Team is paid.
		const pro = await liveSub('pro', u.id);
		if (pro) metadata.replaces = pro.id;
	} else {
		const now = await planFor(u.id);
		if (now.source === 'team')
			throw new BillingError(`Your team plan already includes everything in ${p.name}.`);
		if (now.source === 'staff')
			throw new BillingError(`Your staff account already includes everything in ${p.name}.`);
		// The pass starts at once: its days would run out under Pro.
		if (plan === 'pass' && now.plan.id === 'pro' && now.source === 'subscription')
			throw new BillingError(passUnderPro);
		if (plan === 'week') {
			const no = weekRefusal(now, await weekRefunded(u.id));
			if (no) throw new BillingError(no);
		}
	}
	const already =
		plan === 'team'
			? 'Your team already has a plan. Change seats under Team.'
			: `You already have Pro. To switch between monthly and yearly, write to ${SUPPORT_ADDRESS}.`;
	if (plan === 'pro' && (await liveSub('pro', u.id))) throw new BillingError(already);
	if (plan !== 'team') metadata.start_now = startedAt(startNow);

	const back = `${ORIGIN}/app/settings/${plan === 'team' ? 'team' : 'billing'}`;
	const customer = await customerFor(u);
	const session = await oneCheckout(u.id, async () => {
		// The webhook may lag: Stripe knows a subscription paid a minute ago.
		const subs = await stripe().subscriptions.list({ customer, status: 'all', limit: 100 });
		const live = (p: string) =>
			subs.data.find(
				(s) =>
					ACCESS.includes(s.status) &&
					s.metadata?.plan === p &&
					(p !== 'team' || s.metadata?.organization_id === metadata.organization_id)
			);
		if (!isPass(plan) && live(plan)) throw new BillingError(already);
		if (plan === 'pass' && live('pro')) throw new BillingError(passUnderPro);
		if (
			plan === 'week' &&
			subs.data.some(
				(s) => ACCESS.includes(s.status) && ['pro', 'team'].includes(s.metadata?.plan)
			)
		)
			throw new BillingError(`Your plan already includes everything in the ${p.name}.`);
		if (plan === 'week' && (await passInFlight(customer)))
			throw new BillingError(
				`Your ${plans.pass.name} already includes everything in the ${p.name}.`
			);
		// Team includes Pro: a Team paid a minute ago may not show in planFor yet.
		if (
			plan === 'pro' &&
			subs.data.some((s) => ACCESS.includes(s.status) && s.metadata?.plan === 'team')
		)
			throw new BillingError('Your team plan already includes everything in Pro.');
		const pro = plan === 'team' && !metadata.replaces && live('pro');
		if (pro) metadata.replaces = pro.id;
		await expireOpen(customer);
		return stripe().checkout.sessions.create(
			sold({
				mode: isPass(plan) ? 'payment' : 'subscription',
				// An open checkout paid much later could overlap a plan bought meanwhile.
				expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
				customer,
				client_reference_id: u.id,
				line_items: [{ price: await priceId(key), quantity }],
				// Codes are created in the Stripe dashboard (workshops, launch offers), for Pro
				// only: a 100% code made for Pro must not buy a free pass or up to 1000 Team seats.
				allow_promotion_codes: plan === 'pro',
				metadata,
				saved_payment_method_options: reuseCards,
				...(isPass(plan)
					? { invoice_creation: { enabled: true } }
					: { subscription_data: { metadata } }),
				// Companies need their name, address and VAT number on the invoice.
				...(plan === 'team' && {
					billing_address_collection: 'required' as const,
					tax_id_collection: { enabled: true },
					customer_update: { name: 'auto' as const, address: 'auto' as const }
				}),
				...termsBox(u),
				// plan= lets the page count the upgrade in Plausible (goals.ts); it holds no personal data.
				success_url: `${back}?checkout=done&plan=${plan}`,
				cancel_url: `${back}?checkout=canceled`
			})
		);
	});
	if (!session.url) throw new BillingError('Checkout did not open.');
	return session.url;
}

/** Customer Portal URL. With `subscription`, it opens straight on "update plan" (seats). */
export async function portal(u: Pick<Buyer, 'id' | 'locale'>, subscriptionId?: string) {
	const customer = await customerOf(u.id);
	if (!customer) throw new BillingError('You have no billing account yet.');
	const params = { customer, locale: lang(u), return_url: `${ORIGIN}/app/settings/billing` };
	if (subscriptionId) {
		try {
			// Seat changes have their own portal configuration (stripe-setup.ts). The
			// default one allows no plan changes, so Pro never turns into a Team seat there.
			const configs = await stripe().billingPortal.configurations.list({
				active: true,
				limit: 100
			});
			const seats = configs.data.find((c) => c.metadata?.kubelab === 'team_seats');
			if (!seats) throw new Error('no team_seats portal configuration: run stripe-setup.ts');
			const s = await stripe().billingPortal.sessions.create({
				...params,
				configuration: seats.id,
				return_url: `${ORIGIN}/app/settings/team`,
				flow_data: {
					type: 'subscription_update',
					subscription_update: { subscription: subscriptionId },
					// Without it Stripe lands on the configuration's home, which allows plan updates.
					after_completion: {
						type: 'redirect',
						redirect: { return_url: `${ORIGIN}/app/settings/team` }
					}
				}
			});
			return s.url;
		} catch (e) {
			// No seat configuration yet: open the plain portal.
			console.warn('portal flow', e);
		}
	}
	return (await stripe().billingPortal.sessions.create(params)).url;
}

export type Invoice = {
	id: string;
	number: string | null;
	date: Date;
	amount: number;
	currency: string;
	status: string;
	url: string | null;
};

/** Invoices and whether the subscription stops at the period end. Live from Stripe. */
export async function stripeAccount(userId: string, subscriptionId?: string) {
	const customer = await customerOf(userId);
	if (!customer) return { invoices: [] as Invoice[], canceling: false };
	const [list, sub] = await Promise.all([
		stripe().invoices.list({ customer, limit: 24 }),
		subscriptionId ? stripe().subscriptions.retrieve(subscriptionId) : null
	]);
	return {
		// Drafts are not final and have no number yet: customers never see them.
		invoices: list.data
			.filter((i) => i.status !== 'draft')
			.map((i): Invoice => ({
				id: i.id ?? '',
				number: i.number,
				date: new Date(i.created * 1000),
				// ponytail: two-decimal currencies only (CHF, EUR, USD).
				amount: i.total / 100,
				currency: i.currency.toUpperCase(),
				status: i.status ?? 'draft',
				url: i.hosted_invoice_url ?? i.invoice_pdf ?? null
			})),
		canceling: !!(sub && (sub.cancel_at_period_end || sub.cancel_at))
	};
}

/** The subscription row shown on the billing page: the user's own, Pro or Team before a pass. */
export async function currentSub(userId: string) {
	const [s] = await db
		.select()
		.from(subscription)
		.where(
			and(
				eq(subscription.userId, userId),
				inArray(subscription.status, LIVE),
				gt(subscription.currentPeriodEnd, new Date())
			)
		)
		// A pass bought before Pro keeps running after it: Pro grants the plan and renews.
		.orderBy(sql`${subscription.plan} in ('pass', 'week')`, desc(subscription.currentPeriodEnd))
		.limit(1);
	return s ?? null;
}

/** For the app shell banner. */
export async function paymentFailed(userId: string) {
	const [s] = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				eq(subscription.userId, userId),
				inArray(subscription.status, ['past_due', 'unpaid'])
			)
		)
		.limit(1);
	return !!s;
}

/**
 * Throws BillingError while the user pays for a team: support hands it over first.
 * Returns the Stripe customer and the subscriptions to cancel. Stripe, not our rows:
 * a plan paid a minute ago may not have its webhook yet.
 */
async function billingToEnd(userId: string) {
	const [team] = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				isNotNull(subscription.organizationId),
				inArray(subscription.status, LIVE),
				// The payer, or the owner after a hand-over: deleting the owner deletes the team.
				or(
					eq(subscription.userId, userId),
					sql`${subscription.organizationId} in (select organization_id from ${member}
						where user_id = ${userId} and role = 'owner')`
				)
			)
		)
		.limit(1);
	// Without Stripe set up, no customer can exist.
	const customer = STRIPE_SECRET_KEY
		? ((await customerOf(userId)) ??
			(await stripe().customers.search({ query: `metadata['user_id']:'${userId}'` })).data[0]
				?.id)
		: undefined;
	const subs = customer
		? (await stripe().subscriptions.list({ customer, status: 'all', limit: 100 })).data.filter(
				(s) => s.status !== 'canceled' && s.status !== 'incomplete_expired'
			)
		: [];
	if (team || subs.some((s) => s.metadata?.plan === 'team'))
		throw new BillingError(
			`You pay for a team. Write to ${SUPPORT_ADDRESS} to hand it over before you delete your account.`
		);
	return { customer, subs };
}

/** Before anything else is undone: throws BillingError while the account cannot go. */
export const checkDeletion = async (userId: string) => void (await billingToEnd(userId));

/** Cancels now, without a refund (refunds stay with the owner), and closes open checkouts. */
export async function cancelForDeletion(userId: string) {
	const { customer, subs } = await billingToEnd(userId);
	// A checkout paid after the account is gone would charge for nothing.
	if (customer) await expireOpen(customer);
	for (const s of subs) await stripe().subscriptions.cancel(s.id);
}

/**
 * A suspended learner cannot sign in to cancel: their own subscriptions stop
 * renewing. Team subscriptions stay, the team still uses them. Returns how many.
 */
export async function stopRenewals(userId: string) {
	const subs = await db
		.select({ id: subscription.id })
		.from(subscription)
		.where(
			and(
				eq(subscription.userId, userId),
				isNull(subscription.organizationId),
				inArray(subscription.status, ['active', 'trialing', 'past_due', 'unpaid']),
				notLike(subscription.id, 'pass_%')
			)
		);
	for (const s of subs) await stripe().subscriptions.update(s.id, { cancel_at_period_end: true });
	return subs.length;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * A lost dispute on a Pro or Team payment ends its subscription at once. Stripe then
 * sends customer.subscription.deleted, which stops the plan here.
 */
async function endDisputedSubscription(paymentIntent: string) {
	const [p] = (
		await stripe().invoicePayments.list({
			payment: { type: 'payment_intent', payment_intent: paymentIntent },
			limit: 1,
			expand: ['data.invoice']
		})
	).data;
	const invoice = p && typeof p.invoice === 'object' && 'parent' in p.invoice ? p.invoice : null;
	const sub = invoice?.parent?.subscription_details?.subscription;
	const id = typeof sub === 'string' ? sub : sub?.id;
	if (!id) return;
	const s = await stripe().subscriptions.retrieve(id);
	if (s.status !== 'canceled') await stripe().subscriptions.cancel(id);
}

/** A later pass started where this one ends: it moves back by the time this one loses. */
/** Serialises everything that reads or moves a learner's pass queue until the transaction ends. */
export const lockPasses = (tx: Pick<Tx, 'execute'>, userId: string) =>
	tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'pass:' + userId}))`);

export async function pullLaterPasses(
	tx: Pick<Tx, 'update'>,
	userId: string,
	end: Date,
	at: Date,
	plan: PlanId = 'pass'
) {
	const lost = passLoss(end, at, plan);
	if (lost > 0)
		await tx
			.update(subscription)
			.set({
				currentPeriodEnd: sql`${subscription.currentPeriodEnd} - make_interval(secs => ${lost / 1000})`
			})
			.where(
				and(
					eq(subscription.userId, userId),
					eq(subscription.plan, plan),
					eq(subscription.status, 'paid'),
					// Only passes queued behind this one: a pass queues behind its own kind.
					gte(
						subscription.currentPeriodEnd,
						new Date(end.getTime() + (plans[plan].passDays ?? 0) * 86_400_000)
					)
				)
			);
}

/** Returns the user whose hours a refund took back. */
async function apply(tx: Tx, c: Change): Promise<string | undefined> {
	if (!c) return;
	if (c.kind === 'hours') {
		if (!(await tx.select({ id: user.id }).from(user).where(eq(user.id, c.userId))).length)
			return;
		// One pack per checkout session: the session id is the key, so a retried event adds nothing.
		const added = await tx
			.insert(labPack)
			.values({
				id: c.session,
				userId: c.userId,
				minutes: c.minutes,
				boughtAt: c.at,
				expiresAt: new Date(c.at.getTime() + hourPack.days * 86_400_000),
				paymentIntent: c.paymentIntent,
				customer: c.customer
			})
			.onConflictDoNothing()
			.returning({ id: labPack.id });
		if (added.length)
			await tx.insert(event).values({
				name: 'hours',
				userId: c.userId,
				props: { hours: c.minutes / 60 }
			});
		return;
	}
	if (c.kind === 'revoke') {
		const packs = await tx
			.update(labPack)
			.set({ expiresAt: c.at })
			.where(and(eq(labPack.paymentIntent, c.paymentIntent), gt(labPack.expiresAt, c.at)))
			.returning({ userId: labPack.userId });
		if (packs.length) return packs[0].userId;
		// Hour packs and passes are keyed by their checkout session, so ask Stripe which one it was.
		const [s] = (
			await stripe().checkout.sessions.list({ payment_intent: c.paymentIntent, limit: 1 })
		).data;
		const userId = s?.metadata?.user_id;
		const customer = typeof s?.customer === 'string' ? s.customer : s?.customer?.id;
		if (s?.metadata?.plan === 'hours' && userId) {
			if (!(await tx.select({ id: user.id }).from(user).where(eq(user.id, userId))).length)
				return;
			// The refund came before the checkout event: store the pack already ended, so the
			// checkout event (onConflictDoNothing) cannot add a full one.
			await tx
				.insert(labPack)
				.values({
					id: s.id,
					userId,
					minutes: hourPack.hours * 60,
					boughtAt: new Date(s.created * 1000),
					expiresAt: c.at,
					paymentIntent: c.paymentIntent,
					customer: customer ?? null
				})
				.onConflictDoNothing();
			return;
		}
		const plan = s?.metadata?.plan ?? '';
		if (!isPass(plan) || !userId || !customer) {
			// Anything else paid a subscription invoice: no session, or a subscription-mode one.
			if (c.endSubscription) await endDisputedSubscription(c.paymentIntent);
			return;
		}
		if (!(await tx.select({ id: user.id }).from(user).where(eq(user.id, userId))).length)
			return;
		await lockPasses(tx, userId);
		const [was] = await tx
			.select({ status: subscription.status, end: subscription.currentPeriodEnd })
			.from(subscription)
			.where(eq(subscription.id, `pass_${s.id}`))
			.for('update');
		// The row may not exist yet: a dispute can arrive before the checkout event.
		// Refunded is final, so the checkout event cannot revive it (see the upsert below).
		await tx
			.insert(subscription)
			.values({
				id: `pass_${s.id}`,
				userId,
				organizationId: null,
				stripeCustomerId: customer,
				plan,
				status: 'refunded',
				seats: 1,
				currentPeriodEnd: c.at,
				updatedAt: c.at
			})
			.onConflictDoUpdate({
				target: subscription.id,
				set: { status: 'refunded', updatedAt: c.at }
			});
		if (was?.status === 'paid' && was.end)
			await pullLaterPasses(tx, userId, was.end, c.at, plan);
		await takeBackCertificates(userId, `pass_${s.id}`, tx);
		// A second event for the same payment (a dispute, then its refund) finds it refunded already.
		return was?.status === 'paid' ? userId : undefined;
	}
	if (c.kind === 'cancel') {
		// A Stripe error rolls back and Stripe retries; an ended Pro needs nothing.
		const s = await stripe().subscriptions.retrieve(c.id);
		// replaces= is ours, but only ever stop a subscription of the customer who paid.
		const owner = typeof s.customer === 'string' ? s.customer : s.customer.id;
		if (owner !== c.customer) return;
		if (s.status !== 'canceled' && !s.cancel_at_period_end)
			await stripe().subscriptions.update(c.id, { cancel_at_period_end: true });
		return;
	}
	if (c.kind === 'status') {
		// No clamp here: past_due keeps the plan (clampWorkshops). Only a live plan falls
		// past due: a failed retry on an unpaid or canceled one must not grant access again.
		await tx
			.update(subscription)
			.set({ status: c.status, updatedAt: c.at })
			.where(
				and(
					eq(subscription.id, c.id),
					lte(subscription.updatedAt, c.at),
					inArray(subscription.status, ['active', 'trialing'])
				)
			);
		return;
	}
	const row = { ...c.row };
	// The account may be gone (deleted users cancel first); a missing row would fail the FK forever.
	if (
		row.userId &&
		!(await tx.select({ id: user.id }).from(user).where(eq(user.id, row.userId))).length
	)
		return;
	if (
		row.organizationId &&
		!(
			await tx
				.select({ id: organization.id })
				.from(organization)
				.where(eq(organization.id, row.organizationId))
		).length
	)
		return;
	if (isPass(row.plan) && row.userId) {
		// A second pass starts when the first one of its kind ends. The lock makes passes
		// applied at the same moment see each other, so each one queues behind the last.
		// An Exam Pass bought during a Week Pass starts at once and outranks it (planFor).
		await lockPasses(tx, row.userId);
		const [p] = await tx
			.select({ end: max(subscription.currentPeriodEnd) })
			.from(subscription)
			.where(
				and(
					eq(subscription.userId, row.userId),
					eq(subscription.plan, row.plan),
					eq(subscription.status, 'paid'),
					ne(subscription.id, row.id)
				)
			);
		if (p?.end && p.end > row.updatedAt)
			row.currentPeriodEnd = passEnd(row.plan, row.updatedAt, p.end);
	}
	const [saved] = await tx
		.insert(subscription)
		.values(row)
		.onConflictDoUpdate({
			target: subscription.id,
			set: {
				userId: row.userId,
				organizationId: row.organizationId,
				stripeCustomerId: row.stripeCustomerId,
				plan: row.plan,
				status: row.status,
				seats: row.seats,
				currentPeriodEnd: row.currentPeriodEnd,
				updatedAt: row.updatedAt
			},
			setWhere: and(
				or(
					lt(subscription.updatedAt, row.updatedAt),
					// Stripe stamps whole seconds, and events of one second arrive in any order
					// (created and updated at checkout, a cancel next to a renewal). Within one
					// second, the later stage of a subscription's life wins.
					and(
						eq(subscription.updatedAt, row.updatedAt),
						sql`${stage(subscription.status)} <= ${stage(row.status)}`
					)
				),
				ne(subscription.status, 'refunded')
			)
		})
		// xmax = 0: this statement inserted the row, so the plan is new.
		.returning({ fresh: sql<boolean>`xmax = 0` });
	// Fewer seats or no plan: workshops already created shrink with it.
	if (row.organizationId) await clampWorkshops(row.organizationId, tx);
	if (saved?.fresh && ['active', 'trialing', 'paid'].includes(row.status))
		await tx.insert(event).values({
			name: 'upgrade',
			userId: row.userId,
			props: { plan: row.plan, seats: row.seats }
		});
}

/** Order of a subscription's life: incomplete, then live, unpaid, ended. */
const stage = (s: SQLWrapper | string) =>
	sql`case ${s}::text when 'incomplete' then 0 when 'unpaid' then 2
		when 'canceled' then 3 when 'incomplete_expired' then 3 else 1 end`;

/** Verifies the signature, records the event once, applies it. One transaction: a failure is retried by Stripe. */
export async function handleWebhook(body: string, signature: string | null) {
	if (!STRIPE_WEBHOOK_SECRET) throw new Error('STRIPE_WEBHOOK_SECRET is not set.');
	let event: Stripe.Event;
	try {
		event = stripe().webhooks.constructEvent(body, signature ?? '', STRIPE_WEBHOOK_SECRET);
	} catch {
		throw new BillingError('Invalid signature.');
	}
	let revoked: string | undefined;
	await db.transaction(async (tx) => {
		const fresh = await tx
			.insert(stripeEvent)
			.values({ id: event.id, type: event.type })
			.onConflictDoNothing()
			.returning({ id: stripeEvent.id });
		if (!fresh.length) return;
		revoked = await apply(tx, changeFromEvent(event));
		// A paid learner checkout: purchase-mail.ts confirms the contract.
		const p = purchaseOf(event);
		if (p)
			await tx.execute(sql`INSERT INTO event (name, user_id, props)
				SELECT 'purchase', u.id, ${JSON.stringify({ purchase: p.purchase, kind: p.kind })}::jsonb
				FROM "user" u WHERE u.id = ${p.userId}`);
	});
	// A running lab was sized by the hours the refund took back, as in withdrawal.ts.
	if (revoked) await stopEnv(revoked, null);
	// After the commit, so the row is there. Loaded here: purchase-mail imports this module.
	if (purchaseOf(event))
		void import('#lib/server/purchase-mail.ts')
			.then((x) => x.purchaseConfirmations())
			.catch((e) => console.error('purchase mail', e));
	return event;
}
