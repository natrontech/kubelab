// The cancel button (§312k BGB). The page asks for no password: courts hold that a login
// before the cancellation breaks the rule (KG Berlin, 18.11.2025, 5 UKl 10/25; the BGH has
// not decided yet). Signed in, the learner's own plan is canceled here and now. Anything we
// cannot match goes to support. Every cancellation is confirmed by mail at once, with its
// content, the time we received it and when the contract ends (§312k para. 4).
import { and, eq, gt, inArray, isNotNull, or } from 'drizzle-orm';
import { ADMIN_EMAILS, ORIGIN, SUPPORT_ADDRESS } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { event, labPack, subscription, supportMessage } from '#lib/server/db/schema.ts';
import { ownedOrg, stripe } from '#lib/server/billing.ts';
import { layout, mailError, send } from '#lib/server/email.ts';
import { wait } from '#lib/server/limit.ts';
import { swiss } from '#lib/server/withdrawal.ts';
import { planName } from '#lib/contract.ts';
import { m } from '#lib/paraglide/messages.js';

type Locale = 'en' | 'de';
type Kind = 'pro' | 'team' | 'pass' | 'week' | 'hours';
export type Contract = { id: string; kind: Kind; end: Date };

const DAY = 86_400_000;

/** What a signed-in user can cancel: their own plan, the team they own, passes and hour packs. */
export async function contracts(userId: string, now = new Date()): Promise<Contract[]> {
	const org = await ownedOrg(userId);
	const [subs, packs] = await Promise.all([
		db
			.select({
				id: subscription.id,
				plan: subscription.plan,
				end: subscription.currentPeriodEnd
			})
			.from(subscription)
			.where(
				and(
					org
						? or(eq(subscription.userId, userId), eq(subscription.organizationId, org))
						: eq(subscription.userId, userId),
					inArray(subscription.plan, ['pro', 'team', 'pass', 'week']),
					inArray(subscription.status, [
						'active',
						'trialing',
						'past_due',
						'unpaid',
						'paid'
					]),
					gt(subscription.currentPeriodEnd, now)
				)
			),
		db
			.select({ id: labPack.id, end: labPack.expiresAt })
			.from(labPack)
			.where(
				and(
					eq(labPack.userId, userId),
					isNotNull(labPack.paymentIntent),
					gt(labPack.expiresAt, now)
				)
			)
	]);
	return [
		...subs.map((s) => ({ id: s.id, kind: s.plan as Kind, end: s.end })),
		...packs.map((p) => ({ id: p.id, kind: 'hours' as const, end: p.end }))
	];
}

/** `n` months after `d`. A day the month lacks becomes its last day, as in Stripe's billing. */
function addMonths(d: Date, n: number) {
	const r = new Date(d);
	r.setUTCDate(1);
	r.setUTCMonth(r.getUTCMonth() + n);
	const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
	r.setUTCDate(Math.min(d.getUTCDate(), last));
	return r;
}

/** The first end `step` months apart from the billing anchor, at or after `from`. */
export function endOf(anchor: Date, step: number, from: Date) {
	// Bounded: a broken anchor or date must not hang the request.
	for (let k = step; k <= 1200; k += step) {
		const d = addMonths(anchor, k);
		if (d >= from) return d;
	}
	throw new Error(`no end within 100 years of ${String(anchor)}`);
}

const monthsBetween = (a: Date, b: Date) =>
	(b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();

/**
 * When a plan can end, at or after `from`. Team ends with a paid year. Pro ends with any
 * month, a yearly plan not before its first year is over (§309 no. 9 BGB). An end in a
 * later period is fine: Stripe bills that renewal only up to the end. An end inside the
 * paid period leaves `months` paid after it, which come back.
 */
export function planEnd(
	p: { anchor: Date; start: Date; periodEnd: Date; yearly: boolean; team: boolean },
	from: Date
) {
	let end = p.yearly && p.team ? endOf(p.anchor, 12, from) : endOf(p.anchor, 1, from);
	const firstYear = addMonths(p.start, 12);
	if (p.yearly && !p.team && end < firstYear) end = firstYear;
	if (Math.abs(+end - +p.periodEnd) < DAY) end = p.periodEnd;
	return { end, months: end < p.periodEnd ? monthsBetween(end, p.periodEnd) : 0 };
}

async function endSubscription(id: string, kind: 'pro' | 'team', from: Date) {
	const s = await stripe().subscriptions.retrieve(id);
	const item = s.items.data[0];
	if (!item || s.status === 'canceled')
		return {
			end: new Date((s.ended_at ?? s.canceled_at ?? Date.now() / 1000) * 1000),
			months: 0
		};
	const r = planEnd(
		{
			anchor: new Date(s.billing_cycle_anchor * 1000),
			start: new Date(s.start_date * 1000),
			periodEnd: new Date(item.current_period_end * 1000),
			yearly: item.price.recurring?.interval === 'year',
			team: kind === 'team'
		},
		from
	);
	// No proration inside the paid period: the months after the end come back by hand.
	await stripe().subscriptions.update(id, {
		cancel_at: Math.floor(+r.end / 1000),
		proration_behavior: 'none'
	});
	return r;
}

export type Request = {
	name: string;
	email: string;
	/** One of `contracts()`, or empty with `other`. */
	contract: string;
	other: string;
	type: 'ordinary' | 'extraordinary';
	reason: string;
	/** Null: as early as possible. */
	date: Date | null;
};

export type Receipt = {
	at: Date;
	lines: [string, string][];
	outcome: string;
};

/**
 * Takes a cancellation, carries out what it can and confirms it by mail. Never fails on
 * Stripe or mail: the cancellation stands once received, and support finishes the rest.
 */
export async function cancel(
	u: { id: string } | null,
	r: Request,
	locale: Locale,
	mail = true
): Promise<Receipt> {
	const at = new Date();
	const loc = { locale };
	const own =
		u && r.contract ? (await contracts(u.id, at)).find((c) => c.id === r.contract) : undefined;
	let end = own?.end ?? null;
	let months = 0;
	let failed = false;
	if (own?.kind === 'pro' || own?.kind === 'team')
		try {
			({ end, months } = await endSubscription(
				own.id,
				own.kind,
				r.date && r.date > at ? r.date : at
			));
		} catch (e) {
			console.error(`cancel ${own.id}: Stripe failed`, e);
			failed = true;
		}
	const review = !own || failed || months > 0 || r.type === 'extraordinary';
	const contract = own ? planName(own.kind, locale) : r.other || r.contract;
	const day = (d: Date) => swiss(d, false, locale);
	const lines: [string, string][] = [
		[m.cancel_l_name({}, loc), r.name],
		[m.cancel_l_email({}, loc), r.email],
		[m.cancel_l_contract({}, loc), contract],
		[
			m.cancel_l_type({}, loc),
			r.type === 'extraordinary'
				? m.cancel_extraordinary({}, loc)
				: m.cancel_ordinary({}, loc)
		],
		...(r.type === 'extraordinary'
			? [[m.cancel_l_reason({}, loc), r.reason] as [string, string]]
			: []),
		[m.cancel_l_when({}, loc), r.date ? day(r.date) : m.cancel_asap({}, loc)]
	];
	const renews = own?.kind === 'pro' || own?.kind === 'team';
	const outcome =
		!own || failed
			? m.cancel_review({}, loc)
			: r.type === 'extraordinary'
				? m.cancel_review_cause({ date: day(end!) }, loc)
				: !renews
					? m.cancel_end_fixed({ date: day(end!) }, loc)
					: months
						? `${m.cancel_end_at({ date: day(end!) }, loc)} ${m.cancel_end_refund({ months }, loc)}`
						: m.cancel_end_at({ date: day(end!) }, loc);

	const text = lines.map(([k, v]) => `${k}: ${v}`).join('\n');
	if (u)
		await db.insert(event).values({
			name: 'cancel',
			userId: u.id,
			props: {
				contract: own?.id ?? null,
				type: r.type,
				wanted: r.date?.toISOString() ?? null,
				end: end?.toISOString() ?? null,
				months,
				review
			}
		});
	if (review) {
		await db.insert(supportMessage).values({
			fromAddress: r.email,
			subject: `Cancellation: ${own ? planName(own.kind, 'en') : 'not matched'}`,
			text: [
				`Received ${at.toISOString()} through ${ORIGIN}/cancel.`,
				...(u
					? []
					: [
							'Sent signed out: nobody proved they own the address. Confirm with its owner before ending anything.'
						]),
				own
					? `Contract ${own.id}${end ? `, ends ${end.toISOString()}` : ''}.`
					: 'No contract matched: find it by the address.',
				...(failed ? ['Stripe failed: cancel it by hand.'] : []),
				...(months ? [`Refund ${months}/12 of the latest yearly invoice.`] : []),
				`\n${text}\n`,
				mail
					? `Confirmation sent: ${outcome}`
					: `Confirmation NOT sent (hourly cap): reply with it by hand.\n${outcome}`
			].join('\n'),
			userId: u?.id ?? null
		});
		// Only fixed text goes to the admins. At most 20 alerts an hour, like workshop requests.
		if (!wait('cancel-alert', 20))
			for (const to of ADMIN_EMAILS)
				void send({
					to,
					subject: 'A cancellation needs a look',
					text: `A cancellation is waiting in ${ORIGIN}/admin/support`
				}).catch((e) => console.error('cancel alert failed', mailError(e)));
	}

	const subject = m.cancel_mail_subject({}, loc);
	const body = `${m.mail_withdraw_hello_anon({}, loc)}

${m.cancel_done_at({ at: swiss(at, true, locale) }, loc)}

${text}

${outcome}

${m.cancel_sent_with({ url: `${ORIGIN}/cancel` }, loc)}

${m.mail_withdraw_questions({}, loc)}`;
	if (!mail) return { at, lines, outcome };
	// ponytail: one try. The page shows the same receipt, and support sees a failed send in the log.
	await send({
		to: r.email,
		replyTo: SUPPORT_ADDRESS,
		subject,
		text: body,
		html: layout(subject, body, undefined, { locale })
	}).catch((e) => console.error('cancel mail failed', mailError(e)));
	return { at, lines, outcome };
}
