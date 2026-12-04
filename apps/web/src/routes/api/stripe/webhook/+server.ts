import { error, json } from '@sveltejs/kit';
import { BillingError, handleWebhook } from '#lib/server/billing.ts';

// Stripe signs the raw body, so read it as text before anything parses it.
export const POST = async ({ request }) => {
	try {
		const e = await handleWebhook(
			await request.text(),
			request.headers.get('stripe-signature')
		);
		return json({ received: e.id });
	} catch (e) {
		if (e instanceof BillingError) error(400, e.message);
		throw e; // 500: Stripe retries
	}
};
