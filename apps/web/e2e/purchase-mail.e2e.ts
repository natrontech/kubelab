import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { MAILPIT } from './helpers.ts';

// Stripe's signature: HMAC-SHA256 over "<t>.<body>" with the webhook secret.
const sign = (body: string, secret = process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_dev') => {
	const t = Math.floor(Date.now() / 1000);
	return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
};

/** Mails to `to`, with their text and HTML, newest first. */
async function mails(to: string, want: number) {
	for (let i = 0; i < 30; i++) {
		const r = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
		const list = ((await r.json()).messages ?? []) as { ID: string; Subject: string }[];
		if (list.length >= want)
			return Promise.all(
				list.map(async (x) => {
					const m = (await (await fetch(`${MAILPIT}/api/v1/message/${x.ID}`)).json()) as {
						Text: string;
						HTML: string;
					};
					return { subject: x.Subject, text: m.Text, html: m.HTML };
				})
			);
		await new Promise((r) => setTimeout(r, 500));
	}
	throw new Error(`fewer than ${want} mails for ${to}`);
}

test('a paid checkout gets one confirmation with the withdrawal terms, in the buyer language', async ({
	request
}) => {
	test.skip(
		!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET,
		'needs the Stripe env of make e2e'
	);
	const sql = postgres(process.env.DATABASE_URL!);
	const t = Date.now();
	const ids = [`pm_de_${t}`, `pm_en_${t}`];
	const [de, en] = ids.map((id) => `${id}@example.test`);
	await sql`INSERT INTO "user" (id, name, email, email_verified, locale, created_at, updated_at)
		VALUES (${ids[0]}, 'Anna', ${de}, true, 'de', now(), now()),
			(${ids[1]}, 'Ben', ${en}, true, null, now(), now())`;
	const paid = (n: string, user: string, plan: string) => {
		const body = JSON.stringify({
			id: `evt_${n}`,
			object: 'event',
			type: 'checkout.session.completed',
			created: Math.floor(Date.now() / 1000),
			data: {
				object: {
					id: `cs_${user}_${plan}`,
					object: 'checkout.session',
					mode: 'payment',
					payment_status: 'paid',
					customer: 'cus_e2e',
					payment_intent: `pi_${user}`,
					client_reference_id: user,
					metadata: { plan, user_id: user }
				}
			}
		});
		return request.post('/api/stripe/webhook', {
			headers: { 'stripe-signature': sign(body), 'content-type': 'application/json' },
			data: body
		});
	};
	try {
		expect((await paid(`${t}_1`, ids[0], 'hours')).status()).toBe(200);
		// Stripe sends the same checkout again under a new event id: still one mail.
		expect((await paid(`${t}_2`, ids[0], 'hours')).status()).toBe(200);
		expect((await paid(`${t}_3`, ids[1], 'pass')).status()).toBe(200);

		const [german] = await mails(de, 1);
		expect(german.subject).toBe('Dein Kauf: 20 Lab-Stunden');
		expect(german.text).toMatch(
			/bis und mit \d+\. \w+ \d{4} ohne Angabe von Gründen widerrufen/
		);
		expect(german.text).toContain('Vertrag hier widerrufen');
		expect(german.text).toContain('Muster-Widerrufsformular');
		expect(german.text).toMatch(/\]\(http[^)]*\/de\/legal\/imprint\)/);

		const [english] = await mails(en, 1);
		expect(english.subject).toBe('Your purchase: Exam Pass');
		expect(english.text).toContain('runs for 90 days');
		expect(english.text).toContain('Withdraw from contract here');
		expect(english.text).toContain('Model form');
		// The HTML part renders the terms' Markdown instead of showing it.
		expect(english.html).toMatch(/<h2[^>]*>The service<\/h2>/);
		expect(english.html).toMatch(/<strong>Free:<\/strong>/);
		expect(english.html).toMatch(/<a href="http[^"]*\/legal\/imprint">imprint<\/a>/);
		expect(english.html).not.toMatch(/## |\*\*/);

		await new Promise((r) => setTimeout(r, 1500));
		expect(await mails(de, 1)).toHaveLength(1);
		const claims = await sql`SELECT props->>'purchase' AS p FROM event
			WHERE name = 'mail_purchase' AND user_id IN ${sql(ids)} ORDER BY 1`;
		expect(claims.map((c) => c.p)).toEqual([`cs_${ids[0]}_hours`, `pass_cs_${ids[1]}_pass`]);
	} finally {
		await sql`DELETE FROM event WHERE user_id IN ${sql(ids)}`;
		await sql`DELETE FROM "user" WHERE id IN ${sql(ids)}`;
		await sql.end();
	}
});
