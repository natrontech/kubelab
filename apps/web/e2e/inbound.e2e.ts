import { createHmac } from 'node:crypto';
import { expect, test } from '@playwright/test';
import postgres from 'postgres';
import { login } from './helpers.ts';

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

test('mail that looks like spam waits under Spam, and an admin moves it both ways', async ({
	page,
	request
}) => {
	// The mail of 2026-12-08: an invoice nobody asked for, from a no-reply address.
	const subject = `Rechnung - Hotel ${Date.now()}`;
	const body = JSON.stringify({
		type: 'email.received',
		data: {
			email_id: `e2e-spam-${Date.now()}`,
			from: 'no-reply@shortlink.example',
			to: ['support@kubelab.ch'],
			subject,
			attachments: [{ id: 'a1', filename: 'Rechnung.pdf', content_disposition: 'attachment' }]
		}
	});
	const ok = await request.post('/api/inbound', {
		data: body,
		headers: { 'content-type': 'application/json', ...signed(body) }
	});
	expect(ok.status()).toBe(200);

	const sql = postgres(process.env.DATABASE_URL!);
	const status = async () =>
		(await sql`SELECT status FROM support_message WHERE subject = ${subject}`)[0]?.status;
	try {
		expect(await status()).toBe('spam');
		await login(page, 'admin@example.test', '/admin/support?show=all');
		const row = page.getByRole('listitem').filter({ hasText: subject });
		const tab = (name: RegExp) =>
			page.getByRole('navigation', { name: 'Message filter' }).getByRole('link', { name });
		await expect(tab(/^All$/)).toHaveAttribute('aria-current', 'page');
		await expect(row).toHaveCount(0);

		await tab(/^Spam \(\d+\)$/).click();
		await row.getByRole('button', { name: /^Not spam/ }).click();
		await expect(page.getByText(`Moved to To do: “${subject}”`)).toBeVisible();
		// The admin stays under Spam for the next mail.
		await expect(tab(/^Spam/)).toHaveAttribute('aria-current', 'page');
		await expect(row).toHaveCount(0);
		expect(await status()).toBe('new');

		await tab(/^To do/).click();
		await row.getByRole('button', { name: /^Spam/ }).click();
		await expect(page.getByText(`Moved to Spam: “${subject}”`)).toBeVisible();
		await expect(row).toHaveCount(0);
		expect(await status()).toBe('spam');

		// Spam goes 30 days after it arrived: an old mail cannot be sent there by a slip.
		await sql`UPDATE support_message SET status = 'new', created_at = now() - interval '8 days'
			WHERE subject = ${subject}`;
		await page.reload();
		await expect(row).toHaveCount(1);
		await expect(row.getByRole('button', { name: /^Spam/ })).toHaveCount(0);
		// The page offers no Spam button for it, and the action refuses it too.
		const [{ id }] = await sql`SELECT id FROM support_message WHERE subject = ${subject}`;
		const refused = await page.evaluate(async (id) => {
			const body = new FormData();
			body.set('id', id);
			body.set('spam', '1');
			const r = await fetch('/admin/support?/status', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			return r.text();
		}, id);
		expect(refused).toContain('Only mail of the last 7 days');
		expect(await status()).toBe('new');
	} finally {
		await sql`DELETE FROM support_message WHERE subject = ${subject}`;
		await sql.end();
	}
});
