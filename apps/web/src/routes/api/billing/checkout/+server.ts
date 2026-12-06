import { error } from '@sveltejs/kit';
import { limit, requireUser } from '#lib/server/api.ts';
import { billingJson, checkout, type Paid } from '#lib/server/billing.ts';

/** { plan: 'pro'|'pass'|'team'|'hours', interval?: 'month'|'year', seats?, startNow? } → { url } */
export const POST = async (event) => {
	const u = requireUser(event);
	limit(u.id, 'checkout', 5);
	const b = await event.request.json().catch(() => ({}));
	if (!['pro', 'pass', 'team', 'hours'].includes(b?.plan)) error(400, 'Unknown plan.');
	const interval = b.interval === 'month' ? 'month' : 'year';
	return billingJson(async () => ({
		url: await checkout(u, b.plan as Paid, interval, Number(b.seats) || 0, b.startNow === true)
	}));
};
