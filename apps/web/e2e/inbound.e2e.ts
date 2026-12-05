import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';

// Resend's inbound webhook, signed like Svix does. Without RESEND_API_KEY the body
// is not fetched, so this runs offline.
const secret = process.env.RESEND_WEBHOOK_SECRET!;

function signed(body: string) {
	const id = `msg_${Date.now()}`;
	const ts = Math.floor(Date.now() / 1000);
	const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
	const sig = createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64');
	return { 'svix-id': id, 'svix-timestamp': String(ts), 'svix-signature': `v1,${sig}` };
}

test('inbound support mail is stored only with a valid signature', async ({ request }) => {
	const subject = `Help with my lab ${Date.now()}`;
	const body = JSON.stringify({
		type: 'email.received',
		created_at: new Date().toISOString(),
		data: {
			email_id: `e2e-${Date.now()}`,
			from: 'learner@example.test',
			to: ['support@kubelab.ch'],
			subject
		}
	});
	const forged = await request.post('/api/inbound', {
		data: body,
		headers: {
			'content-type': 'application/json',
			'svix-id': 'x',
			'svix-timestamp': '1',
			'svix-signature': 'v1,AAAA'
		}
	});
	expect(forged.status()).toBe(400);

	const ok = await request.post('/api/inbound', {
		data: body,
		headers: { 'content-type': 'application/json', ...signed(body) }
	});
	expect(ok.status()).toBe(200);
	// Resend retries with the same email_id: stored once.
	const again = await request.post('/api/inbound', {
		data: body,
		headers: { 'content-type': 'application/json', ...signed(body) }
	});
	expect(again.status()).toBe(200);

	const sql = postgres(process.env.DATABASE_URL!);
	const rows =
		await sql`SELECT from_address, user_id FROM support_message WHERE subject = ${subject}`;
	await sql.end();
	expect(rows).toHaveLength(1);
	expect(rows[0].from_address).toBe('learner@example.test');
	expect(rows[0].user_id).not.toBeNull();
});
