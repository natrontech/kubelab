import { PRICING } from '$app/env/private';
import { currentSub, customerOf, stripeAccount } from '#lib/server/billing.ts';
import { minutesUsed, planFor } from '#lib/server/lab.ts';

export const load = async ({ locals }) => {
	const id = locals.user!.id;
	const [{ plan, source }, used, sub, customer] = await Promise.all([
		planFor(id),
		minutesUsed(id),
		currentSub(id),
		customerOf(id)
	]);
	const recurring = sub && !sub.id.startsWith('pass_') ? sub.id : undefined;
	return {
		plan: { id: plan.id, name: plan.name, hours: plan.hoursPerMonth },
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
