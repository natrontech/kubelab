import { PRICING } from '$app/env/private';
import { currentSub, customerOf, stripeAccount } from '#lib/server/billing.ts';
import { quota } from '#lib/server/lab.ts';
import { hoursLabel } from '#lib/plans.ts';

export const load = async ({ locals }) => {
	const id = locals.user!.id;
	const [{ plan, source, used, bonus }, sub, customer] = await Promise.all([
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
		source,
		sub: sub && {
			plan: sub.plan,
			status: sub.status,
			seats: sub.seats,
			end: sub.currentPeriodEnd,
			team: !!sub.organizationId
		},
		usedMinutes: used,
		prices: { pro: PRICING.pro ?? null, pass: PRICING.pass ?? null },
		hasCustomer: !!customer,
		// Streamed: the page renders before Stripe answers.
		stripe: stripeAccount(id, recurring)
	};
};
