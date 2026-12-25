import { PRICING, SUPPORT_ADDRESS } from '$app/env/private';
import { currentSub, customerOf, stripeAccount } from '#lib/server/billing.ts';
import { mayBuyPacks, packsBoughtThisMonth, quota, weekRefunded } from '#lib/server/lab.ts';
import { weekForSale } from '#lib/server/marketing.ts';
import { hourPack, hoursLabel, packsPerMonth } from '#lib/plans.ts';
import { codeOf, inviteMinutes, isInvitePack, settleReferrals } from '#lib/server/referral.ts';
import { withdrawable } from '#lib/server/withdrawal.ts';
import { db } from '#lib/server/db/index.ts';
import { labPack } from '#lib/server/db/schema.ts';
import { and, eq, gte, isNotNull } from 'drizzle-orm';

export const load = async ({ locals, url }) => {
	const id = locals.user!.id;
	await settleReferrals(id);
	// Back from an hour-pack checkout: a pack bought since the checkout opened (billing.ts).
	const since = Number(url.searchParams.get('since'));
	const back = Number.isSafeInteger(since) && since > 0 && since < 1e11;
	const [
		{ plan, source, until, used, bonus, planTotal, packList },
		refunded,
		bought,
		sub,
		customer,
		code,
		gifted,
		pack
	] = await Promise.all([
		quota(id),
		weekRefunded(id),
		packsBoughtThisMonth(id),
		currentSub(id),
		customerOf(id),
		codeOf(id),
		inviteMinutes(id),
		back
			? db
					.select({ id: labPack.id })
					.from(labPack)
					// Paid packs only: an invite reward (settleReferrals above) is no purchase.
					.where(
						and(
							eq(labPack.userId, id),
							isNotNull(labPack.paymentIntent),
							gte(labPack.boughtAt, new Date(since * 1000))
						)
					)
					.limit(1)
			: [true]
	]);
	const recurring = sub && !sub.id.startsWith('pass_') ? sub.id : undefined;
	return {
		plan: {
			id: plan.id,
			name: plan.name,
			hours: plan.hours,
			once: !!plan.once,
			label: hoursLabel(plan),
			// A Week Pass's hours end with it, not with the month.
			until: until ?? null
		},
		extraHours: bonus / 60,
		packs: packList.map((p) => ({
			minutes: p.left,
			expiresAt: p.expiresAt,
			invite: isInvitePack(p.id)
		})),
		invite: { url: `${url.origin}/r/${code}`, hours: gifted / 60 },
		pack: mayBuyPacks(plan.id)
			? {
					hours: hourPack.hours,
					days: hourPack.days,
					left: Math.max(0, packsPerMonth(plan.id) - bought)
				}
			: null,
		source,
		sub: sub && {
			plan: sub.plan,
			status: sub.status,
			seats: sub.seats,
			end: sub.currentPeriodEnd,
			team: !!sub.organizationId
		},
		// Plan hours only: minutes past them came out of hour packs.
		usedMinutes: Math.min(used, planTotal),
		prices: {
			pro: PRICING.pro ?? null,
			pass: PRICING.pass ?? null,
			hours: PRICING.hours ?? null,
			// Hidden until it has a price, and after a refunded Week Pass (billing-events.ts).
			week: weekForSale() && !refunded ? PRICING.week : null
		},
		hasCustomer: !!customer,
		packArrived: pack.length > 0,
		support: SUPPORT_ADDRESS,
		// Streamed: the page renders before Stripe answers.
		stripe: stripeAccount(id, recurring),
		// The payment intent stays on the server.
		withdrawals: withdrawable(id).then((list) =>
			list.map(({ id, kind, name, boughtAt, until, refund, currency }) => ({
				id,
				kind,
				name,
				boughtAt,
				until,
				refund: refund / 100,
				currency: currency.toUpperCase()
			}))
		)
	};
};
