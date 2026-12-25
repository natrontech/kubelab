import { error } from '@sveltejs/kit';
import { limit, requireUser } from '#lib/server/api.ts';
import { billingJson, checkout, type Paid } from '#lib/server/billing.ts';

/** { plan: 'pro'|'pass'|'week'|'team'|'hours', interval?: 'month'|'year' (Pro, default month), seats?, startNow? } → { url } */
export const POST = async (event) => {
	const u = requireUser(event);
	limit(u.id, 'checkout', 5);
	const b = await event.request.json().catch(() => ({}));
	if (!['pro', 'pass', 'week', 'team', 'hours'].includes(b?.plan)) error(400, 'Unknown plan.');
	// Pro monthly first. Team is sold by the year only.
	const interval = b.plan === 'pro' && b.interval !== 'year' ? 'month' : 'year';
	return billingJson(async () => ({
		url: await checkout(u, b.plan as Paid, interval, Number(b.seats) || 0, b.startNow === true)
	}));
};
