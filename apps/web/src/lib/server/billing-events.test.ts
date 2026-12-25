import { describe, expect, it } from 'vitest';
import Stripe from 'stripe';
import {
	changeFromEvent,
	passEnd,
	planByLookupKey,
	purchaseOf,
	unrecordedPacks,
	weekRefusal
} from './billing-events.ts';
import { passLoss, plans } from '#lib/plans.ts';

const stripe = new Stripe('sk_test_123');
const secret = 'whsec_test';

// Signs a payload like Stripe does and parses it back, as the webhook route does.
function signed(type: string, object: object, created = 1_800_000_000) {
	const payload = JSON.stringify({
		id: 'evt_1',
		object: 'event',
		type,
		created,
		data: { object }
	});
	const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
	return stripe.webhooks.constructEvent(payload, header, secret);
}

describe('changeFromEvent', () => {
	it('maps lookup keys to plans', () => {
		expect(planByLookupKey).toEqual({
			pro_monthly: 'pro',
			pro_yearly: 'pro',
			pass_90d: 'pass',
			pass_7d: 'week',
			team_seat_yearly: 'team'
		});
	});

	it('rejects a forged signature', () => {
		const payload = JSON.stringify({ id: 'evt_1', type: 'x', data: { object: {} } });
		expect(() => stripe.webhooks.constructEvent(payload, 't=1,v1=bad', secret)).toThrow();
	});

	it('grants a pass for 90 days from the event time', () => {
		const c = changeFromEvent(
			signed('checkout.session.completed', {
				id: 'cs_1',
				mode: 'payment',
				payment_status: 'paid',
				customer: 'cus_1',
				client_reference_id: 'u1',
				metadata: { plan: 'pass', user_id: 'u1' }
			})
		);
		expect(c).toMatchObject({
			kind: 'upsert',
			row: {
				id: 'pass_cs_1',
				userId: 'u1',
				plan: 'pass',
				status: 'paid',
				stripeCustomerId: 'cus_1'
			}
		});
		expect(c?.kind === 'upsert' && c.row.currentPeriodEnd.toISOString()).toBe(
			new Date((1_800_000_000 + 90 * 86_400) * 1000).toISOString()
		);
	});

	it('adds an hour pack sized by plans.ts, whatever metadata says', () => {
		const c = changeFromEvent(
			signed('checkout.session.completed', {
				id: 'cs_h',
				mode: 'payment',
				payment_status: 'paid',
				customer: 'cus_1',
				payment_intent: 'pi_h',
				metadata: { plan: 'hours', user_id: 'u1', minutes: '99999' }
			})
		);
		expect(c).toEqual({
			kind: 'hours',
			session: 'cs_h',
			userId: 'u1',
			minutes: 20 * 60,
			paymentIntent: 'pi_h',
			customer: 'cus_1',
			at: new Date(1_800_000_000 * 1000)
		});
		const unpaid = signed('checkout.session.completed', {
			id: 'cs_h2',
			mode: 'payment',
			payment_status: 'unpaid',
			metadata: { plan: 'hours', user_id: 'u1' }
		});
		expect(changeFromEvent(unpaid)).toBeNull();
	});

	it('ends the hour pack of a refunded or disputed payment', () => {
		const at = new Date(1_800_000_000 * 1000);
		for (const [type, object] of [
			[
				'charge.refunded',
				{ id: 'ch_1', object: 'charge', payment_intent: 'pi_h', refunded: true }
			],
			[
				'charge.dispute.created',
				{ id: 'dp_1', object: 'dispute', payment_intent: 'pi_h', status: 'needs_response' }
			]
		] as const)
			expect(changeFromEvent(signed(type, object))).toEqual({
				kind: 'revoke',
				paymentIntent: 'pi_h',
				endSubscription: false,
				at
			});
		expect(
			changeFromEvent(
				signed('charge.refunded', { id: 'ch_2', payment_intent: null, refunded: true })
			)
		).toBeNull();
	});

	it('ends a subscription only when its dispute is lost, and ignores inquiries', () => {
		const dispute = (type: string, status: string) =>
			changeFromEvent(
				signed(type, { id: 'dp_2', object: 'dispute', payment_intent: 'pi_s', status })
			);
		expect(dispute('charge.dispute.created', 'warning_needs_response')).toBeNull();
		expect(dispute('charge.dispute.closed', 'warning_closed')).toBeNull();
		expect(dispute('charge.dispute.closed', 'won')).toBeNull();
		expect(dispute('charge.dispute.closed', 'lost')).toEqual({
			kind: 'revoke',
			paymentIntent: 'pi_s',
			endSubscription: true,
			at: new Date(1_800_000_000 * 1000)
		});
	});

	it('ignores subscription checkouts and unpaid sessions', () => {
		expect(
			changeFromEvent(
				signed('checkout.session.completed', { id: 'cs_2', mode: 'subscription' })
			)
		).toBeNull();
		expect(
			changeFromEvent(
				signed('checkout.session.completed', {
					id: 'cs_3',
					mode: 'payment',
					payment_status: 'unpaid',
					metadata: { plan: 'pass', user_id: 'u1' }
				})
			)
		).toBeNull();
	});

	it('takes plan, seats and period end from a team subscription', () => {
		const c = changeFromEvent(
			signed('customer.subscription.updated', {
				id: 'sub_1',
				customer: 'cus_1',
				status: 'active',
				metadata: { user_id: 'u1', organization_id: 'org1', plan: 'team' },
				items: {
					data: [
						{
							quantity: 7,
							current_period_end: 1_900_000_000,
							price: { lookup_key: 'team_seat_yearly' }
						}
					]
				}
			})
		);
		expect(c).toMatchObject({
			kind: 'upsert',
			row: { id: 'sub_1', plan: 'team', seats: 7, organizationId: 'org1', status: 'active' }
		});
	});

	it('marks the subscription past due when a renewal fails, not a seat upgrade', () => {
		const failed = (billing_reason: string) =>
			changeFromEvent(
				signed('invoice.payment_failed', {
					id: 'in_1',
					billing_reason,
					parent: { subscription_details: { subscription: 'sub_1' } }
				})
			);
		expect(failed('subscription_cycle')).toMatchObject({
			kind: 'status',
			id: 'sub_1',
			status: 'past_due'
		});
		expect(failed('subscription_update')).toBeNull();
	});

	it('keeps the purchase on a partial refund', () => {
		expect(
			changeFromEvent(
				signed('charge.refunded', { id: 'ch_3', payment_intent: 'pi_h', refunded: false })
			)
		).toBeNull();
	});

	it('grants a pass bought with a 100% code', () => {
		const c = changeFromEvent(
			signed('checkout.session.completed', {
				id: 'cs_free',
				mode: 'payment',
				payment_status: 'no_payment_required',
				customer: 'cus_1',
				metadata: { plan: 'pass', user_id: 'u1' }
			})
		);
		expect(c).toMatchObject({ kind: 'upsert', row: { id: 'pass_cs_free', plan: 'pass' } });
	});

	it('stops the Pro that a paid Team checkout replaces', () => {
		const team = (payment_status: string) =>
			changeFromEvent(
				signed('checkout.session.completed', {
					id: 'cs_t',
					mode: 'subscription',
					payment_status,
					customer: 'cus_1',
					metadata: { plan: 'team', user_id: 'u1', replaces: 'sub_pro' }
				})
			);
		expect(team('paid')).toEqual({ kind: 'cancel', id: 'sub_pro', customer: 'cus_1' });
		expect(team('unpaid')).toBeNull();
	});

	it('keeps a Pro switched to the Team price a Pro, so its later events still count', () => {
		const c = changeFromEvent(
			signed('customer.subscription.deleted', {
				id: 'sub_pro',
				customer: 'cus_1',
				status: 'active',
				metadata: { plan: 'pro', user_id: 'u1' },
				items: {
					data: [
						{
							quantity: 1,
							current_period_end: 1,
							price: { lookup_key: 'team_seat_yearly' }
						}
					]
				}
			})
		);
		expect(c).toMatchObject({
			kind: 'upsert',
			row: { id: 'sub_pro', plan: 'pro', organizationId: null }
		});
	});

	it('skips subscriptions without a known user or plan', () => {
		const c = changeFromEvent(
			signed('customer.subscription.created', {
				id: 'sub_2',
				customer: 'cus_2',
				status: 'active',
				metadata: {},
				items: {
					data: [{ quantity: 1, current_period_end: 1, price: { lookup_key: 'other' } }]
				}
			})
		);
		expect(c).toBeNull();
	});
});

describe('unrecordedPacks', () => {
	const session = (
		id: string,
		plan: string,
		payment_status: string,
		mode = 'payment',
		user_id = 'u1'
	) =>
		({
			id,
			mode,
			payment_status,
			metadata: { plan, user_id }
		}) as unknown as Stripe.Checkout.Session;

	it('counts paid hour packs that have no pack row yet', () => {
		const done = [
			session('cs_recorded', 'hours', 'paid'),
			session('cs_lagging', 'hours', 'paid'),
			session('cs_promo', 'hours', 'no_payment_required'),
			session('cs_debit_pending', 'hours', 'unpaid'),
			session('cs_pass', 'pass', 'paid'),
			session('cs_pro', 'hours', 'paid', 'subscription'),
			session('cs_other_user', 'hours', 'paid', 'payment', 'u2')
		];
		expect(unrecordedPacks(done, new Set(['cs_recorded']), 'u1')).toBe(2);
		expect(
			unrecordedPacks(done, new Set(['cs_recorded', 'cs_lagging', 'cs_promo']), 'u1')
		).toBe(0);
		expect(unrecordedPacks([], new Set(), 'u1')).toBe(0);
	});
});

describe('purchaseOf', () => {
	const done = (object: object) => purchaseOf(signed('checkout.session.completed', object));
	const paid = { payment_status: 'paid', client_reference_id: 'u1' };

	it('names each learner purchase by the id a withdrawal uses', () => {
		expect(
			done({
				...paid,
				id: 'cs_p',
				mode: 'subscription',
				subscription: 'sub_1',
				metadata: { plan: 'pro' }
			})
		).toEqual({ purchase: 'sub_1', kind: 'pro', userId: 'u1' });
		expect(
			done({
				...paid,
				id: 'cs_x',
				mode: 'payment',
				metadata: { plan: 'pass', user_id: 'u2' }
			})
		).toEqual({ purchase: 'pass_cs_x', kind: 'pass', userId: 'u2' });
		expect(done({ ...paid, id: 'cs_h', mode: 'payment', metadata: { plan: 'hours' } })).toEqual(
			{
				purchase: 'cs_h',
				kind: 'hours',
				userId: 'u1'
			}
		);
	});

	it('skips Team, unpaid checkouts and other events', () => {
		expect(
			done({
				...paid,
				id: 'cs_t',
				mode: 'subscription',
				subscription: 'sub_t',
				metadata: { plan: 'team' }
			})
		).toBeNull();
		expect(
			done({
				id: 'cs_u',
				mode: 'payment',
				payment_status: 'unpaid',
				client_reference_id: 'u1',
				metadata: { plan: 'pass' }
			})
		).toBeNull();
		expect(
			done({
				id: 'cs_n',
				mode: 'payment',
				payment_status: 'paid',
				metadata: { plan: 'pass' }
			})
		).toBeNull();
		expect(purchaseOf(signed('customer.subscription.created', { id: 'sub_1' }))).toBeNull();
	});
});

describe('Week Pass', () => {
	const at = new Date(1_800_000_000 * 1000);
	const day = 86_400_000;
	const bought = (plan: string) =>
		signed('checkout.session.completed', {
			id: 'cs_w',
			mode: 'payment',
			payment_status: 'paid',
			customer: 'cus_1',
			client_reference_id: 'u1',
			metadata: { plan, user_id: 'u1' }
		});

	it('upserts a pass row for 7 days from the event time', () => {
		const c = changeFromEvent(bought('week'));
		expect(c).toMatchObject({
			kind: 'upsert',
			row: { id: 'pass_cs_w', userId: 'u1', plan: 'week', status: 'paid' }
		});
		expect(c?.kind === 'upsert' && +c.row.currentPeriodEnd).toBe(+at + 7 * day);
		expect(purchaseOf(bought('week'))).toEqual({
			purchase: 'pass_cs_w',
			kind: 'week',
			userId: 'u1'
		});
	});

	it('queues behind a running Week Pass and brings its own 7 days', () => {
		const running = new Date(+at + 3 * day);
		expect(+passEnd('week', at, running)).toBe(+running + 7 * day);
		// The last one already ended: the new one starts at once.
		expect(+passEnd('week', at, new Date(+at - day))).toBe(+at + 7 * day);
		expect(+passEnd('week', at)).toBe(+at + 7 * day);
	});

	it('ends on a full refund, and a queued one moves back by what it loses', () => {
		const c = changeFromEvent(
			signed('charge.refunded', {
				id: 'ch_w',
				object: 'charge',
				refunded: true,
				payment_intent: 'pi_w'
			})
		);
		expect(c).toMatchObject({ kind: 'revoke', paymentIntent: 'pi_w' });
		// Refunded 2 days in: the queued pass moves back by the 5 days left.
		expect(passLoss(new Date(+at + 5 * day), at, 'week')).toBe(5 * day);
		// Refunded before it started: all 7 days, never more.
		expect(passLoss(new Date(+at + 30 * day), at, 'week')).toBe(7 * day);
	});

	it('is the first purchase from Free, and not sold again after a refunded one', () => {
		const free = { plan: plans.free, source: 'free' };
		expect(weekRefusal(free, false)).toBeNull();
		expect(weekRefusal({ plan: plans.week, source: 'subscription' }, false)).toBeNull();
		expect(weekRefusal(free, true)).toMatch(/ended by a refund, a withdrawal or a dispute/);
		expect(weekRefusal({ plan: plans.pro, source: 'subscription' }, false)).toMatch(/already/);
		expect(weekRefusal({ plan: plans.pro, source: 'staff' }, false)).toMatch(/already/);
		expect(weekRefusal({ plan: plans.team, source: 'team' }, false)).toMatch(/already/);
		expect(weekRefusal({ plan: plans.pass, source: 'subscription' }, false)).toMatch(
			/Exam Pass/
		);
		expect(weekRefusal({ plan: plans.workshop, source: 'workshop' }, false)).toMatch(
			/workshop/
		);
	});
});
