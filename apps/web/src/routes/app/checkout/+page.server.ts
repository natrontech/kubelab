import { error } from '@sveltejs/kit';
import { PRICING } from '$app/env/private';
import { liveSub } from '#lib/server/billing.ts';
import { planFor } from '#lib/server/lab.ts';
import { hourPack, plans } from '#lib/plans.ts';

/**
 * The step before Stripe: what the learner buys, and their request to start at once.
 * Checkout with Managed Payments shows no text of ours, so the request is asked here.
 */
export const load = async ({ locals, url }) => {
	const u = locals.user!;
	const want = url.searchParams.get('plan');
	const plan = (['pro', 'pass', 'team', 'hours'] as const).find((p) => p === want);
	if (!plan) error(404, 'Not found');
	// Pro monthly first: only interval=year buys its year. Team is sold by the year only.
	const interval =
		plan === 'pro' && url.searchParams.get('interval') !== 'year' ? 'month' : 'year';
	const seats = Math.min(
		1000,
		Math.max(plans.team.minSeats ?? 1, Math.floor(Number(url.searchParams.get('seats'))) || 0)
	);
	const price = PRICING[plan];
	const each =
		plan === 'pro'
			? price?.[interval === 'month' ? 'monthly' : 'yearly']
			: plan === 'team'
				? price?.yearly
				: price?.once;
	const now = await planFor(u.id);
	const note =
		plan === 'hours'
			? now.plan.once
				? ('hours_free' as const)
				: ('hours_plan' as const)
			: plan === 'pro' && now.plan.id === 'pass'
				? ('pro_over_pass' as const)
				: plan === 'team' && (await liveSub('pro', u.id))
					? ('team_over_pro' as const)
					: null;
	return {
		plan,
		interval,
		seats,
		amount: each ? (plan === 'team' ? each * seats : each) : null,
		currency: price?.currency ?? 'CHF',
		note,
		until: new Date(Date.now() + hourPack.days * 86_400_000)
	};
};
