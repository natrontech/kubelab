import { facts, narrowFor, pricing, weekForSale } from '#lib/server/marketing.ts';
import { planFor, weekRefunded } from '#lib/server/lab.ts';
import { weekRefusal } from '#lib/server/billing-events.ts';

export const load = async ({ locals }) => {
	const now = locals.user ? await planFor(locals.user.id) : null;
	// No Week Pass card for an account that checkout would refuse (weekRefusal).
	const week =
		!now ||
		!weekForSale() ||
		weekRefusal(now, now.plan.id === 'free' && (await weekRefunded(locals.user!.id))) === null;
	return {
		pricing: pricing(),
		facts: facts(),
		narrow: narrowFor(locals.user),
		current: now?.plan.id ?? null,
		week
	};
};
