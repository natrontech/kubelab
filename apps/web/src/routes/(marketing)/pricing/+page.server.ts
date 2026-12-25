import { facts, narrowFor, pricing } from '#lib/server/marketing.ts';
import { planFor } from '#lib/server/lab.ts';

export const load = async ({ locals }) => ({
	pricing: pricing(),
	facts: facts(),
	narrow: narrowFor(locals.user),
	current: locals.user ? (await planFor(locals.user.id)).plan.id : null
});
