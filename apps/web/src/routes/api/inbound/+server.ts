import { RESEND_API_KEY, RESEND_WEBHOOK_SECRET, SUPPORT_ADDRESS } from '$app/env/private';
import { error, json } from '@sveltejs/kit';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { supportMessage, user } from '#lib/server/db/schema.ts';
import { address, forUs, spam, verifySvix } from '#lib/server/inbound.ts';

type Received = {
	type?: string;
	data?: {
		email_id?: string;
		from?: string;
		to?: string[];
		cc?: string[];
		bcc?: string[];
		received_for?: string[];
		subject?: string;
		attachments?: { content_disposition?: string | null; content_id?: string | null }[];
	};
};

// Resend posts each mail it receives here, for every domain of the account. The text is
// untrusted: it is stored as plain text, capped, and only ever rendered as text (admin/support).
// Attachments are never fetched or stored: only their number is read, to file the mail.
export const POST = async ({ request }) => {
	if (!RESEND_WEBHOOK_SECRET) error(503, 'Inbound mail is not configured.');
	const body = await request.text();
	if (body.length > 1_000_000 || !verifySvix(RESEND_WEBHOOK_SECRET, body, request.headers))
		error(400, 'Bad signature.');
	const evt = JSON.parse(body) as Received;
	if (evt.type !== 'email.received' || !evt.data?.email_id) return json({ ignored: true });
	// Another product's mail: never fetched, never stored. 200, or Resend retries it for days.
	if (!forUs(evt.data, SUPPORT_ADDRESS.split('@')[1].toLowerCase()))
		return json({ ignored: true });

	// Postgres refuses a NUL in text, and Resend would retry that mail for hours.
	const clean = (s: string) => s.replaceAll('\0', '');
	const from = clean(address(String(evt.data.from ?? '')));
	let subject = String(evt.data.subject ?? '');
	let text = '';
	let dmarc: string | undefined;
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
		const mail = (await r.json()) as {
			subject?: string;
			text?: string | null;
			html?: string;
			// Verdicts of Resend's receiving server, null for mail from before it kept them.
			authentication?: { dmarc?: string } | null;
		};
		subject = mail.subject ?? subject;
		dmarc = mail.authentication?.dmarc;
		text = mail.text ?? (mail.html ?? '').replace(/<[^>]*>/g, ' ');
	} else text = '(Body not fetched: RESEND_API_KEY is not set.)';

	// A confirmed account only: anyone can sign up with someone else's address, and deleting
	// that unconfirmed account would take the owner's mail with it (account.ts).
	const [account] = from
		? await db
				.select({ id: user.id })
				.from(user)
				.where(and(eq(user.email, from), eq(user.emailVerified, true)))
		: [];
	const [known] = from
		? await db
				.select({ id: supportMessage.id })
				.from(supportMessage)
				.where(and(eq(supportMessage.fromAddress, from), ne(supportMessage.status, 'spam')))
				.limit(1)
		: [];
	const files = Array.isArray(evt.data.attachments) ? evt.data.attachments : [];
	await db
		.insert(supportMessage)
		.values({
			resendId: id,
			fromAddress: from || '(unknown)',
			subject: clean(subject).slice(0, 300) || '(no subject)',
			text: clean(text).slice(0, 50_000),
			// A mail that fails DMARC is not the account's: no link, so not in its data export.
			userId: (dmarc !== 'fail' && account?.id) || null,
			status: spam({
				from,
				account: !!account,
				known: !!known,
				dmarc,
				attachments: files.filter(
					(a) => a?.content_disposition !== 'inline' && !a?.content_id
				).length
			})
				? 'spam'
				: 'new'
		})
		.onConflictDoNothing();
	return json({ stored: true });
};
