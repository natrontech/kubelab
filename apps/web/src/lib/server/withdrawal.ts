// Withdrawal within 14 days (EU consumer law: Directive 2011/83/EU, Art. 9, 14 and 11a).
// Every learner who buys Pro, an Exam Pass or an hour pack for themselves gets it. Team is
// bought by organizations and has none. At checkout the learner asks us to start at once
// (billing.ts, termsBox), so a withdrawal refunds only the part not used yet.
import { and, eq, gt, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { SUPPORT_ADDRESS } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { event, labPack, subscription } from '#lib/server/db/schema.ts';
import { hourPack, plans } from '#lib/plans.ts';
import { money } from '#lib/money.ts';
import { minutesUsed, packsOf, stopEnv } from '#lib/server/lab.ts';
import { BillingError, pullLaterPasses, stripe } from '#lib/server/billing.ts';
import { takeBackCertificates } from '#lib/server/progress.ts';
import { layout, mailError, send } from '#lib/server/email.ts';

const DAY = 86_400_000;

/**
 * The 14 days start the day after the purchase. The last day counts from the UTC date with
 * one day extra, so a buyer east of UTC keeps their own last day. A last day on a weekend
 * moves to Monday (Reg. 1182/71 Art. 3(4)). The result is 04:00 UTC the day after it.
 */
// ponytail: public holidays do not extend it; add a list if a lawyer asks.
export function withdrawUntil(boughtAt: Date) {
	const last = new Date(
		Date.UTC(boughtAt.getUTCFullYear(), boughtAt.getUTCMonth(), boughtAt.getUTCDate() + 15)
	);
	const wd = last.getUTCDay();
	last.setUTCDate(last.getUTCDate() + (wd === 6 ? 2 : wd === 0 ? 1 : 0) + 1);
	last.setUTCHours(4); // the EU's outermost regions lie up to four hours west of UTC
	return last;
}

/** Cents to refund: the unused share of what was paid, never more than is still refundable. */
export function refundFor(paid: number, refunded: number, used: number) {
	const share = Math.min(1, Math.max(0, Number.isFinite(used) ? used : 1));
	return Math.max(0, Math.min(paid - refunded, Math.floor(paid * (1 - share))));
}

/**
 * Share of Pro or a pass used: the time passed or the lab hours used, whichever is larger.
 * The plan gives `hours` a month over the paid period. Without the hours, a learner could
 * use a whole month in two days and get most of the price back.
 */
export function planShare(elapsed: number, period: number, minutes: number, hours: number) {
	const months = Math.max(1, Math.round(period / (30 * DAY)));
	return Math.max(elapsed / period, minutes / (hours * 60 * months));
}

export type Withdrawable = {
	/** Stripe subscription id, pass_<checkout session> or the hour pack's checkout session. */
	id: string;
	kind: 'pro' | 'pass' | 'hours';
	name: string;
	boughtAt: Date;
	until: Date;
	/** Cents. */
	refund: number;
	currency: string;
	paymentIntent: string | null;
};

const idOf = (x: string | { id: string } | null | undefined) =>
	typeof x === 'string' ? x : (x?.id ?? null);

/** What a payment brought in and what was already refunded, in cents. */
async function paidBy(paymentIntent: string | null) {
	if (!paymentIntent) return { paid: 0, refunded: 0, currency: 'chf' };
	const p = await stripe().paymentIntents.retrieve(paymentIntent, { expand: ['latest_charge'] });
	const charge = typeof p.latest_charge === 'object' ? p.latest_charge : null;
	return {
		paid: p.amount_received,
		refunded: charge?.amount_refunded ?? 0,
		currency: p.currency
	};
}

async function pro(id: string, userId: string, now: Date): Promise<Withdrawable | null> {
	const s = await stripe().subscriptions.retrieve(id, { expand: ['latest_invoice'] });
	const boughtAt = new Date(s.start_date * 1000);
	const until = withdrawUntil(boughtAt);
	const item = s.items.data[0];
	const invoice = typeof s.latest_invoice === 'object' ? s.latest_invoice : null;
	// Within 14 days a monthly or yearly plan has only its first invoice; a renewal is no new contract.
	if (
		until <= now ||
		!item ||
		s.status === 'canceled' ||
		s.metadata.user_id !== userId ||
		invoice?.billing_reason !== 'subscription_create'
	)
		return null;
	const [payment] = (
		await stripe().invoicePayments.list({ invoice: invoice.id!, status: 'paid', limit: 1 })
	).data;
	const pi =
		payment?.payment.type === 'payment_intent' ? idOf(payment.payment.payment_intent) : null;
	const [m, minutes] = await Promise.all([paidBy(pi), minutesUsed(userId, false, boughtAt)]);
	const period = (item.current_period_end - item.current_period_start) * 1000;
	return {
		id,
		kind: 'pro',
		name: item.price.recurring?.interval === 'year' ? 'Pro, yearly' : 'Pro, monthly',
		boughtAt,
		until,
		refund: refundFor(
			m.paid,
			m.refunded,
			planShare(now.getTime() - boughtAt.getTime(), period, minutes, plans.pro.hours)
		),
		currency: m.currency,
		paymentIntent: pi
	};
}

async function pass(
	row: { id: string; currentPeriodEnd: Date; updatedAt: Date },
	userId: string,
	now: Date
): Promise<Withdrawable | null> {
	// A paid pass row is written once, by the checkout event: updatedAt is the purchase.
	const until = withdrawUntil(row.updatedAt);
	if (until <= now) return null;
	const s = await stripe().checkout.sessions.retrieve(row.id.slice('pass_'.length));
	if ((s.metadata?.user_id || s.client_reference_id) !== userId) return null;
	const pi = idOf(s.payment_intent);
	const days = (plans.pass.passDays ?? 90) * DAY;
	// A second pass starts when the first ends, so its own start counts, not the purchase.
	const start = row.currentPeriodEnd.getTime() - days;
	const [m, minutes] = await Promise.all([
		paidBy(pi),
		minutesUsed(userId, false, new Date(start))
	]);
	return {
		id: row.id,
		kind: 'pass',
		name: 'Exam Pass',
		boughtAt: row.updatedAt,
		until,
		refund: refundFor(
			m.paid,
			m.refunded,
			planShare(now.getTime() - start, days, minutes, plans.pass.hours)
		),
		currency: m.currency,
		paymentIntent: pi
	};
}

/** The learner's own purchases that can still be withdrawn, from the database and Stripe. */
export async function withdrawable(userId: string, now = new Date()) {
	const since = new Date(now.getTime() - 19 * DAY); // withdrawUntil is at most 18 days on
	const [subs, packs] = await Promise.all([
		db
			.select({
				id: subscription.id,
				plan: subscription.plan,
				currentPeriodEnd: subscription.currentPeriodEnd,
				updatedAt: subscription.updatedAt
			})
			.from(subscription)
			.where(
				and(
					eq(subscription.userId, userId),
					isNull(subscription.organizationId),
					or(
						and(
							eq(subscription.plan, 'pro'),
							inArray(subscription.status, ['active', 'trialing'])
						),
						and(
							eq(subscription.plan, 'pass'),
							eq(subscription.status, 'paid'),
							gt(subscription.updatedAt, since)
						)
					)
				)
			),
		db
			.select({
				id: labPack.id,
				minutes: labPack.minutes,
				boughtAt: labPack.boughtAt,
				paymentIntent: labPack.paymentIntent
			})
			.from(labPack)
			.where(
				and(
					eq(labPack.userId, userId),
					isNotNull(labPack.paymentIntent),
					gt(labPack.boughtAt, since),
					gt(labPack.expiresAt, now)
				)
			)
	]);
	const left = packs.length
		? new Map((await packsOf(userId, now)).map((p) => [p.id, p.left]))
		: new Map<string, number>();
	const items = await Promise.all([
		...subs.map((s) => (s.plan === 'pro' ? pro(s.id, userId, now) : pass(s, userId, now))),
		...packs.map(async (p): Promise<Withdrawable | null> => {
			const until = withdrawUntil(p.boughtAt);
			const unused = left.get(p.id) ?? 0;
			if (until <= now || !unused) return null;
			const m = await paidBy(p.paymentIntent);
			return {
				id: p.id,
				kind: 'hours',
				name: `${hourPack.hours} lab hours`,
				boughtAt: p.boughtAt,
				until,
				refund: refundFor(m.paid, m.refunded, (p.minutes - unused) / p.minutes),
				currency: m.currency,
				paymentIntent: p.paymentIntent
			};
		})
	]);
	return items.filter((w): w is Withdrawable => !!w);
}

const swiss = (d: Date, time = false) =>
	d.toLocaleString('en-CH', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		...(time && { hour: '2-digit', minute: '2-digit' }),
		timeZone: 'Europe/Zurich'
	});

/**
 * Refunds the unused part, ends the purchase and confirms by email. Safe to repeat: the
 * refund is found again by its metadata, and only the first completion writes and mails.
 */
export async function withdraw(u: { id: string; name: string; email: string }, id: string) {
	const now = new Date();
	const w = (await withdrawable(u.id, now)).find((x) => x.id === id);
	if (!w)
		throw new BillingError(
			`This purchase cannot be withdrawn here any more. Write to ${SUPPORT_ADDRESS}.`
		);
	let refund = 0;
	if (w.paymentIntent && w.refund > 0) {
		const prior = (
			await stripe().refunds.list({ payment_intent: w.paymentIntent, limit: 100 })
		).data.find(
			(r) =>
				r.metadata?.withdrawal === w.id && r.status !== 'failed' && r.status !== 'canceled'
		);
		// One key per purchase: a second request with another amount fails instead of refunding twice.
		const r =
			prior ??
			(await stripe().refunds.create(
				{
					payment_intent: w.paymentIntent,
					amount: w.refund,
					metadata: { withdrawal: w.id, user_id: u.id }
				},
				{ idempotencyKey: `withdraw-${w.id}` }
			));
		refund = r.amount;
	}
	if (w.kind === 'pro') {
		const s = await stripe().subscriptions.retrieve(w.id);
		if (s.status !== 'canceled') await stripe().subscriptions.cancel(w.id);
	}
	// A partial refund leaves packs and passes running (billing-events.ts), so end them here.
	const first = await db.transaction(async (tx) => {
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'withdraw:' + w.id}))`);
		const [done] = await tx
			.select({ id: event.id })
			.from(event)
			.where(and(eq(event.name, 'withdraw'), sql`${event.props}->>'purchase' = ${w.id}`))
			.limit(1);
		if (done) return false;
		if (w.kind === 'hours')
			await tx
				.update(labPack)
				.set({ expiresAt: now })
				.where(and(eq(labPack.id, w.id), gt(labPack.expiresAt, now)));
		else {
			const [was] = await tx
				.update(subscription)
				.set({ status: w.kind === 'pass' ? 'refunded' : 'canceled', updatedAt: now })
				.where(
					and(
						eq(subscription.id, w.id),
						inArray(subscription.status, ['active', 'trialing', 'paid'])
					)
				)
				.returning({ end: subscription.currentPeriodEnd });
			// A partial refund skips billing.ts revoke, so passes bought ahead move back here.
			if (w.kind === 'pass' && was?.end) await pullLaterPasses(tx, u.id, was.end, now);
			await takeBackCertificates(u.id, w.id, tx);
		}
		await tx.insert(event).values({
			name: 'withdraw',
			userId: u.id,
			props: { purchase: w.id, kind: w.kind, refund, currency: w.currency }
		});
		return true;
	});
	// A running lab was sized by the hours before the withdrawal and would run on to its end.
	await stopEnv(u.id);
	const amount = money(refund / 100, w.currency.toUpperCase());
	if (first) {
		const ended =
			w.kind === 'pro'
				? 'Pro ended at once and does not renew.'
				: w.kind === 'pass'
					? 'The Exam Pass ended at once.'
					: 'The hour pack ended at once.';
		const text = `Hello ${u.name || 'there'},

We received your withdrawal on ${swiss(now, true)} (Swiss time).

Contract: ${w.name}, bought on ${swiss(w.boughtAt)}.
Refund: ${refund ? `${amount} to the payment method you used. Banks usually show it within 5 to 10 days.` : 'nothing, because nothing was paid or nothing is left unused.'}
${ended}

Questions? Reply to this email.`;
		// The withdrawal stands even if the mail fails; the event row is the record.
		await send({
			to: u.email,
			replyTo: SUPPORT_ADDRESS,
			subject: 'We received your withdrawal',
			text,
			html: layout('We received your withdrawal', text)
		}).catch((e) => console.error('withdrawal mail', mailError(e)));
	}
	return { refund: refund / 100, currency: w.currency.toUpperCase() };
}
