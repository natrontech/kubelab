import { RESEND_API_KEY, RESEND_WEBHOOK_SECRET } from '$app/env/private';
import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { supportMessage, user } from '#lib/server/db/schema.ts';
import { address, verifySvix } from '#lib/server/inbound.ts';

type Received = { type?: string; data?: { email_id?: string; from?: string; subject?: string } };

// Resend posts each mail to a kubelab.ch address here. The text is untrusted: it is
// stored as plain text, capped, and only ever rendered as text (admin/support).
export const POST = async ({ request }) => {
	if (!RESEND_WEBHOOK_SECRET) error(503, 'Inbound mail is not configured.');
	const body = await request.text();
	if (body.length > 1_000_000 || !verifySvix(RESEND_WEBHOOK_SECRET, body, request.headers))
		error(400, 'Bad signature.');
	const evt = JSON.parse(body) as Received;
	if (evt.type !== 'email.received' || !evt.data?.email_id) return json({ ignored: true });

	const from = address(String(evt.data.from ?? ''));
	let subject = String(evt.data.subject ?? '');
	let text = '';
	// A retried webhook carries the same email_id: store it once.
	const id = evt.data.email_id;
	const [seen] = await db
		.select({ id: supportMessage.id })
		.from(supportMessage)
		.where(eq(supportMessage.resendId, id));
	if (seen) return json({ stored: false });
	if (RESEND_API_KEY) {
		const r = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(id)}`, {
			headers: { authorization: `Bearer ${RESEND_API_KEY}` },
			signal: AbortSignal.timeout(10_000)
		});
		// A failed fetch makes Resend retry the webhook later.
		if (!r.ok) error(502, 'Could not fetch the mail from Resend.');
		const mail = (await r.json()) as { subject?: string; text?: string | null; html?: string };
		subject = mail.subject ?? subject;
		text = mail.text ?? (mail.html ?? '').replace(/<[^>]*>/g, ' ');
	} else text = '(Body not fetched: RESEND_API_KEY is not set.)';

	const [known] = from
		? await db.select({ id: user.id }).from(user).where(eq(user.email, from))
		: [];
	await db
		.insert(supportMessage)
		.values({
			resendId: id,
			fromAddress: from || '(unknown)',
			subject: subject.slice(0, 300) || '(no subject)',
			text: text.slice(0, 50_000),
			userId: known?.id ?? null
		})
		.onConflictDoNothing();
	return json({ stored: true });
};
