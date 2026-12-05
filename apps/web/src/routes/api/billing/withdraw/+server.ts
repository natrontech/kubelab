import { error } from '@sveltejs/kit';
import { limit, requireUser } from '#lib/server/api.ts';
import { billingJson } from '#lib/server/billing.ts';
import { withdraw } from '#lib/server/withdrawal.ts';

/** { id } of a purchase from the billing page → { refund, currency } */
export const POST = async (event) => {
	const u = requireUser(event);
	limit(u.id, 'withdraw', 5);
	const b = await event.request.json().catch(() => ({}));
	if (typeof b?.id !== 'string' || !b.id || b.id.length > 255) error(400, 'Which purchase?');
	return billingJson(() => withdraw(u, b.id));
};
