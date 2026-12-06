// Stripe event → subscription row. Pure, so it runs in tests without a database.
import type Stripe from 'stripe';
import { hourPack, plans, type PlanId } from '#lib/plans.ts';

/** Stripe price lookup key → plan, built from plans.ts. */
export const planByLookupKey: Record<string, PlanId> = Object.fromEntries(
	Object.values(plans).flatMap((p) => Object.values(p.stripe ?? {}).map((key) => [key, p.id]))
);

export type SubRow = {
	id: string;
	userId: string | null;
	organizationId: string | null;
	stripeCustomerId: string;
	plan: PlanId;
	status: string;
	seats: number;
	currentPeriodEnd: Date;
	/** Event time. Older events never overwrite newer state. */
	updatedAt: Date;
};

export type Change =
	| { kind: 'upsert'; row: SubRow }
	| { kind: 'status'; id: string; status: string; at: Date }
	/** An hour pack, keyed by its checkout session so a retried event adds it once. */
	| {
			kind: 'hours';
			session: string;
			userId: string;
			minutes: number;
			paymentIntent: string | null;
			customer: string | null;
			at: Date;
	  }
	/**
	 * A fully refunded or disputed payment: the hour pack or Exam Pass it bought ends.
	 * A lost dispute on a subscription payment also ends that subscription.
	 */
	| { kind: 'revoke'; paymentIntent: string; endSubscription: boolean; at: Date }
	/** A paid Team checkout replaces the buyer's own Pro: it stops renewing. */
	| { kind: 'cancel'; id: string; customer: string | null }
	| null;

// A 100% promotion code completes a checkout without a payment.
const settled = (s: Stripe.Checkout.Session) =>
	s.payment_status === 'paid' || s.payment_status === 'no_payment_required';

/** Paid hour-pack checkouts without a pack row yet: their checkout event can lag, or retry
 *  for days while the webhook is down. The monthly pack cap counts them too. A pending bank
 *  debit does not count until it settles. */
export const unrecordedPacks = (
	sessions: Stripe.Checkout.Session[],
	recorded: Set<string>,
	userId: string
) =>
	sessions.filter(
		(s) =>
			s.mode === 'payment' &&
			s.metadata?.plan === 'hours' &&
			s.metadata.user_id === userId &&
			settled(s) &&
			!recorded.has(s.id)
	).length;

const idOf = (x: string | { id: string } | null | undefined) =>
	typeof x === 'string' ? x : (x?.id ?? null);

export type Purchase = { purchase: string; kind: 'pro' | 'pass' | 'hours'; userId: string };

/**
 * A learner's own paid checkout for Pro, an Exam Pass or an hour pack: the contract that
 * purchase-mail.ts confirms. The id is the one withdrawal.ts uses. Team buyers are businesses.
 */
export function purchaseOf(e: Stripe.Event): Purchase | null {
	if (
		e.type !== 'checkout.session.completed' &&
		e.type !== 'checkout.session.async_payment_succeeded'
	)
		return null;
	const s = e.data.object;
	const userId = s.metadata?.user_id || s.client_reference_id;
	if (!settled(s) || !userId) return null;
	const plan = s.metadata?.plan;
	if (s.mode === 'subscription' && plan === 'pro') {
		const sub = idOf(s.subscription);
		return sub ? { purchase: sub, kind: 'pro', userId } : null;
	}
	if (s.mode !== 'payment') return null;
	if (plan === 'pass') return { purchase: `pass_${s.id}`, kind: 'pass', userId };
	if (plan === 'hours') return { purchase: s.id, kind: 'hours', userId };
	return null;
}

export function changeFromEvent(e: Stripe.Event): Change {
	const at = new Date(e.created * 1000);
	switch (e.type) {
		case 'checkout.session.completed':
		case 'checkout.session.async_payment_succeeded': {
			// Subscriptions arrive through customer.subscription.*; only one-time payments
			// and the Pro that a Team checkout replaces land here.
			const s = e.data.object;
			if (!settled(s)) return null;
			if (s.mode === 'subscription')
				return s.metadata?.replaces
					? { kind: 'cancel', id: s.metadata.replaces, customer: idOf(s.customer) }
					: null;
			if (s.mode !== 'payment') return null;
			const userId = s.metadata?.user_id || s.client_reference_id;
			// The pack size comes from plans.ts, never from metadata.
			if (s.metadata?.plan === 'hours')
				return userId
					? {
							kind: 'hours',
							session: s.id,
							userId,
							minutes: hourPack.hours * 60,
							paymentIntent: idOf(s.payment_intent),
							customer: idOf(s.customer),
							at
						}
					: null;
			if (s.metadata?.plan !== 'pass') return null;
			const customer = idOf(s.customer);
			if (!userId || !customer) return null;
			return {
				kind: 'upsert',
				row: {
					id: `pass_${s.id}`,
					userId,
					organizationId: null,
					stripeCustomerId: customer,
					plan: 'pass',
					status: 'paid',
					seats: 1,
					currentPeriodEnd: new Date(
						at.getTime() + (plans.pass.passDays ?? 0) * 86_400_000
					),
					updatedAt: at
				}
			};
		}
		case 'customer.subscription.created':
		case 'customer.subscription.updated':
		case 'customer.subscription.deleted': {
			const s = e.data.object;
			const item = s.items.data[0];
			const userId = s.metadata.user_id || null;
			const organizationId = s.metadata.organization_id || null;
			const priced = planByLookupKey[item?.price.lookup_key ?? ''];
			// A Team price without an organization is a Pro switched in a portal: it stays the
			// plan it was bought as, so its later events (cancel, delete) still reach its row.
			const plan =
				priced === 'team' && !organizationId
					? s.metadata.plan
					: (priced ?? s.metadata.plan);
			const customer = idOf(s.customer);
			// ponytail: subscriptions made outside our checkout carry no user_id; we skip them.
			if (
				!item ||
				!customer ||
				(plan !== 'pro' && plan !== 'team') ||
				(!userId && !organizationId) ||
				(plan === 'team' && !organizationId)
			)
				return null;
			return {
				kind: 'upsert',
				row: {
					id: s.id,
					userId,
					organizationId,
					stripeCustomerId: customer,
					plan,
					status: s.status,
					seats: item.quantity ?? 1,
					currentPeriodEnd: new Date(item.current_period_end * 1000),
					updatedAt: at
				}
			};
		}
		case 'charge.refunded':
		case 'charge.dispute.created':
		case 'charge.dispute.closed': {
			const o = e.data.object;
			if (e.type === 'charge.refunded') {
				// A partial refund is a goodwill gesture: the purchase stays.
				if (!e.data.object.refunded) return null;
			} else {
				const status = e.data.object.status;
				// An inquiry (warning_*) moves no money.
				if (status.startsWith('warning_')) return null;
				// Packs and passes end when a dispute opens, since the money is held then.
				// A subscription ends only when the dispute is lost: Stripe cannot revive a
				// canceled one, and a won dispute must leave the customer paying.
				if (e.type === 'charge.dispute.closed' && status !== 'lost') return null;
			}
			const pi = idOf(o.payment_intent);
			return pi
				? {
						kind: 'revoke',
						paymentIntent: pi,
						endSubscription: e.type === 'charge.dispute.closed',
						at
					}
				: null;
		}
		case 'invoice.payment_failed': {
			// Only a failed renewal makes the plan past due. A failed seat upgrade
			// leaves the subscription as it was (the portal keeps the change pending).
			const i = e.data.object;
			if (i.billing_reason !== 'subscription_cycle') return null;
			const sub = idOf(i.parent?.subscription_details?.subscription);
			return sub ? { kind: 'status', id: sub, status: 'past_due', at } : null;
		}
	}
	return null;
}
