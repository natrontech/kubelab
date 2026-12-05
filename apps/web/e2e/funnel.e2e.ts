import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';

// Stripe's signature: HMAC-SHA256 over "<t>.<body>" with the webhook secret.
const sign = (body: string, secret = process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_dev') => {
	const t = Math.floor(Date.now() / 1000);
	return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
};

test('a new paid plan counts one upgrade, its later updates none', async ({ request }) => {
	// make e2e sets both (stripe-mock). CI has no Stripe: a key there would reach the real API.
	test.skip(
		!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET,
		'needs the Stripe env of make e2e'
	);
	const sql = postgres(process.env.DATABASE_URL!);
	const sub = `sub_e2e_${Date.now()}`;
	// Its own account: parallel tests never see this plan.
	const [u] =
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${sub}, 'E2E Buyer', ${`${sub}@example.test`}, true, now(), now()) RETURNING id`;
	const send = (type: string, n: number) => {
		const body = JSON.stringify({
			id: `evt_${sub}_${n}`,
			object: 'event',
			type,
			created: Math.floor(Date.now() / 1000) + n,
			data: {
				object: {
					id: sub,
					object: 'subscription',
					customer: 'cus_e2e',
					status: 'active',
					metadata: { user_id: u.id, plan: 'pro' },
					items: {
						data: [
							{
								quantity: 1,
								current_period_end: 2e9,
								price: { lookup_key: 'pro_monthly' }
							}
						]
					}
				}
			}
		});
		return request.post('/api/stripe/webhook', {
			headers: { 'stripe-signature': sign(body), 'content-type': 'application/json' },
			data: body
		});
	};
	try {
		expect((await send('customer.subscription.created', 0)).status()).toBe(200);
		expect((await send('customer.subscription.updated', 1)).status()).toBe(200);
		const rows = await sql`SELECT props FROM event WHERE name = 'upgrade' AND user_id = ${u.id}
			AND created_at > now() - interval '1 minute'`;
		expect(rows.map((r) => r.props)).toEqual([{ plan: 'pro', seats: 1 }]);
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${u.id}`; // cascades to the subscription
		await sql`DELETE FROM event WHERE user_id = ${u.id}`;
		await sql.end();
	}
});
