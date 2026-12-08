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

test('events from the same second leave the latest stage of the plan', async ({ request }) => {
	test.skip(
		!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET,
		'needs the Stripe env of make e2e'
	);
	const sql = postgres(process.env.DATABASE_URL!);
	const sub = `sub_e2e_tie_${Date.now()}`;
	const [u] =
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${sub}, 'E2E Buyer', ${`${sub}@example.test`}, true, now(), now()) RETURNING id`;
	// Stripe stamps whole seconds; delivery order is not guaranteed.
	const created = Math.floor(Date.now() / 1000);
	const send = (type: string, status: string) => {
		const body = JSON.stringify({
			id: `evt_${sub}_${type}_${status}`,
			object: 'event',
			type,
			created,
			data: {
				object: {
					id: sub,
					object: 'subscription',
					customer: 'cus_e2e',
					status,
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
		expect((await send('customer.subscription.updated', 'active')).status()).toBe(200);
		expect((await send('customer.subscription.created', 'incomplete')).status()).toBe(200);
		const status = async () =>
			(await sql`SELECT status FROM subscription WHERE id = ${sub}`)[0].status;
		expect(await status()).toBe('active');
		// A cancel next to a renewal update of the same second: the cancel holds.
		expect((await send('customer.subscription.deleted', 'canceled')).status()).toBe(200);
		expect((await send('customer.subscription.updated', 'past_due')).status()).toBe(200);
		expect(await status()).toBe('canceled');
		// The last failed retry of the same second does not bring the plan back.
		const failed = JSON.stringify({
			id: `evt_${sub}_failed`,
			object: 'event',
			type: 'invoice.payment_failed',
			created,
			data: {
				object: {
					id: `in_${sub}`,
					object: 'invoice',
					billing_reason: 'subscription_cycle',
					parent: { subscription_details: { subscription: sub } }
				}
			}
		});
		const r = await request.post('/api/stripe/webhook', {
			headers: { 'stripe-signature': sign(failed), 'content-type': 'application/json' },
			data: failed
		});
		expect(r.status()).toBe(200);
		expect(await status()).toBe('canceled');
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql`DELETE FROM event WHERE user_id = ${u.id}`;
		await sql.end();
	}
});

test('a paid hour pack is added once and ends when its payment is refunded', async ({
	request
}) => {
	test.skip(
		!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET,
		'needs the Stripe env of make e2e'
	);
	const sql = postgres(process.env.DATABASE_URL!);
	const t = Date.now();
	const [u] =
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${`e2e-pack-${t}`}, 'E2E Pack', ${`e2e-pack-${t}@example.test`}, true, now(), now()) RETURNING id`;
	const send = (n: number, type: string, object: object) => {
		const body = JSON.stringify({
			id: `evt_pack_${t}_${n}`,
			object: 'event',
			type,
			created: Math.floor(t / 1000) - 60 + n, // in the past, like a real event
			data: { object }
		});
		return request.post('/api/stripe/webhook', {
			headers: { 'stripe-signature': sign(body), 'content-type': 'application/json' },
			data: body
		});
	};
	const paid = {
		id: `cs_pack_${t}`,
		object: 'checkout.session',
		mode: 'payment',
		payment_status: 'paid',
		customer: 'cus_e2e',
		payment_intent: `pi_pack_${t}`,
		metadata: { user_id: u.id, plan: 'hours' }
	};
	const live = async () =>
		(
			await sql`SELECT minutes FROM lab_pack WHERE user_id = ${u.id} AND expires_at > now()`
		).map((r) => r.minutes);
	try {
		expect((await send(0, 'checkout.session.completed', paid)).status()).toBe(200);
		expect((await send(1, 'checkout.session.async_payment_succeeded', paid)).status()).toBe(
			200
		);
		expect(await live()).toEqual([1200]);
		// A lab sized by the pack's hours stops with the refund, as with a withdrawal.
		await sql`INSERT INTO environment (user_id, size, state, expires_at)
			VALUES (${u.id}, 'small', 'ready', now() + interval '1 hour')`;
		const refund = {
			id: `ch_${t}`,
			object: 'charge',
			payment_intent: `pi_pack_${t}`,
			refunded: true
		};
		expect((await send(2, 'charge.refunded', refund)).status()).toBe(200);
		expect(await live()).toEqual([]);
		expect(
			(await sql`SELECT state FROM environment WHERE user_id = ${u.id}`).map((r) => r.state)
		).toEqual(['stopping']);

		// A workshop's lab was not paid by the pack: the refund of a second pack leaves it on.
		await sql`UPDATE environment SET state = 'stopped' WHERE user_id = ${u.id}`;
		await sql`INSERT INTO organization (id, name, slug, created_at)
			VALUES (${`org-pack-${t}`}, 'E2E Pack', ${`e2e-pack-${t}`}, now())`;
		const [ws] =
			await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
			VALUES (${`org-pack-${t}`}, ${u.id}, 'E2E pack', ${`E2EP${t}`}, 'kubernetes-basics', 1, now(), now() + interval '2 hours')
			RETURNING id`;
		await sql`INSERT INTO environment (user_id, size, state, expires_at, workshop_id)
			VALUES (${u.id}, 'small', 'ready', now() + interval '1 hour', ${ws.id})`;
		const second = `pi_pack2_${t}`;
		expect(
			(
				await send(3, 'checkout.session.completed', {
					...paid,
					id: `cs_pack2_${t}`,
					payment_intent: second
				})
			).status()
		).toBe(200);
		expect(await live()).toEqual([1200]);
		expect(
			(
				await send(4, 'charge.refunded', {
					...refund,
					id: `ch2_${t}`,
					payment_intent: second
				})
			).status()
		).toBe(200);
		expect(await live()).toEqual([]);
		expect(
			(await sql`SELECT state FROM environment WHERE workshop_id = ${ws.id}`).map(
				(r) => r.state
			)
		).toEqual(['ready']);
	} finally {
		await sql`DELETE FROM environment WHERE user_id = ${u.id}`;
		await sql`DELETE FROM workshop WHERE code = ${`E2EP${t}`}`;
		await sql`DELETE FROM organization WHERE id = ${`org-pack-${t}`}`;
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql`DELETE FROM event WHERE user_id = ${u.id}`;
		await sql.end();
	}
});

test('fewer team seats shrink the open workshops of the team', async ({ request }) => {
	test.skip(
		!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET,
		'needs the Stripe env of make e2e'
	);
	const sql = postgres(process.env.DATABASE_URL!);
	const t = Date.now();
	const sub = `sub_seats_${t}`;
	const [u] =
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${`e2e-seats-${t}`}, 'E2E Trainer', ${`e2e-seats-${t}@example.test`}, true, now(), now()) RETURNING id`;
	const [org] = await sql`INSERT INTO organization (id, name, slug, created_at)
		VALUES (${`org-seats-${t}`}, 'E2E Seats', ${`e2e-seats-${t}`}, now()) RETURNING id`;
	const code = `S${String(t).slice(-3).replace(/[01]/g, '2')}-SEAT`;
	const [ws] =
		await sql`INSERT INTO workshop (organization_id, owner_id, title, code, course_id, seats, starts_at, ends_at)
		VALUES (${org.id}, ${u.id}, 'E2E seats', ${code}, 'kubernetes-basics', 12, now() + interval '1 day', now() + interval '1 day 4 hours')
		RETURNING id`;
	await sql`INSERT INTO pool_reservation (workshop_id, size, count, starts_at, ends_at)
		VALUES (${ws.id}, 'small', 12, now() + interval '1 day', now() + interval '1 day 4 hours')`;
	const send = (n: number, type: string, status: string, quantity: number) => {
		const body = JSON.stringify({
			id: `evt_${sub}_${n}`,
			object: 'event',
			type,
			created: Math.floor(t / 1000) - 60 + n,
			data: {
				object: {
					id: sub,
					object: 'subscription',
					customer: 'cus_e2e',
					status,
					metadata: { user_id: u.id, organization_id: org.id, plan: 'team' },
					items: {
						data: [
							{
								quantity,
								current_period_end: 2e9,
								price: { lookup_key: 'team_seat_yearly' }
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
	const seats = async () =>
		(
			await sql`SELECT w.seats, r.count FROM workshop w JOIN pool_reservation r ON r.workshop_id = w.id
				WHERE w.id = ${ws.id}`
		).map((r) => [r.seats, r.count]);
	try {
		expect((await send(0, 'customer.subscription.created', 'active', 12)).status()).toBe(200);
		expect(await seats()).toEqual([[12, 12]]);
		expect((await send(1, 'customer.subscription.updated', 'active', 5)).status()).toBe(200);
		expect(await seats()).toEqual([[5, 5]]);
		expect((await send(2, 'customer.subscription.deleted', 'canceled', 5)).status()).toBe(200);
		expect(await seats()).toEqual([[0, 0]]);
	} finally {
		await sql`DELETE FROM workshop WHERE id = ${ws.id}`;
		await sql`DELETE FROM subscription WHERE id = ${sub}`;
		await sql`DELETE FROM organization WHERE id = ${org.id}`;
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql`DELETE FROM event WHERE user_id = ${u.id}`;
		await sql.end();
	}
});

test('Exam Passes paid at the same moment run one after the other', async ({ request }) => {
	test.skip(
		!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET,
		'needs the Stripe env of make e2e'
	);
	const sql = postgres(process.env.DATABASE_URL!);
	const t = Date.now();
	const [u] =
		await sql`INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
		VALUES (${`e2e-pass-${t}`}, 'E2E Pass', ${`e2e-pass-${t}@example.test`}, true, now(), now()) RETURNING id`;
	const send = (n: number) => {
		const body = JSON.stringify({
			id: `evt_pass_${t}_${n}`,
			object: 'event',
			type: 'checkout.session.completed',
			created: Math.floor(t / 1000) - 60,
			data: {
				object: {
					id: `cs_pass_${t}_${n}`,
					object: 'checkout.session',
					mode: 'payment',
					payment_status: 'paid',
					customer: 'cus_e2e',
					payment_intent: `pi_pass_${t}_${n}`,
					metadata: { user_id: u.id, plan: 'pass' }
				}
			}
		});
		return request.post('/api/stripe/webhook', {
			headers: { 'stripe-signature': sign(body), 'content-type': 'application/json' },
			data: body
		});
	};
	try {
		// Stripe delivers both at once, for example after an outage.
		const sent = await Promise.all([send(0), send(1), send(2), send(3)]);
		expect(sent.map((r) => r.status())).toEqual([200, 200, 200, 200]);
		const ends = await sql`SELECT current_period_end AS e FROM subscription
			WHERE user_id = ${u.id} ORDER BY e`;
		const days = ends.map((r) => Math.round((r.e.getTime() - t) / 86_400_000));
		expect(days).toEqual([90, 180, 270, 360]);
	} finally {
		await sql`DELETE FROM "user" WHERE id = ${u.id}`;
		await sql`DELETE FROM event WHERE user_id = ${u.id}`;
		await sql.end();
	}
});
