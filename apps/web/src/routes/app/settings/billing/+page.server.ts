import { PRICING } from '$app/env/private';
import { currentSub, customerOf, stripeAccount } from '#lib/server/billing.ts';
import { quota } from '#lib/server/lab.ts';
import { hourPack, hoursLabel } from '#lib/plans.ts';

export const load = async ({ locals }) => {
	const id = locals.user!.id;
	const [{ plan, source, used, bonus, packs }, sub, customer] = await Promise.all([
		quota(id),
		currentSub(id),
		customerOf(id)
	]);
	const recurring = sub && !sub.id.startsWith('pass_') ? sub.id : undefined;
	return {
		plan: {
			id: plan.id,
			name: plan.name,
			hours: plan.hours,
			once: !!plan.once,
			label: hoursLabel(plan)
		},
		extraHours: bonus / 60,
		packHours: packs / 60,
		pack: hourPack.plans.includes(plan.id)
			? {
					hours: hourPack.hours,
					left: Math.max(0, hourPack.perMonth - Math.floor(packs / (hourPack.hours * 60)))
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
		usedMinutes: used,
		prices: {
			pro: PRICING.pro ?? null,
			pass: PRICING.pass ?? null,
			hours: PRICING.hours ?? null
		},
		hasCustomer: !!customer,
		// Streamed: the page renders before Stripe answers.
		stripe: stripeAccount(id, recurring)
	};
};
