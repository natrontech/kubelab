// Outgoing mail through Resend's HTTPS API (production). Locally, email.ts uses Mailpit over SMTP.
export type ResendMail = {
	from: string;
	to: string;
	subject: string;
	text: string;
	html?: string;
	replyTo?: string;
	headers?: Record<string, string>;
};

export class ResendError extends Error {
	// Only the status and Resend's error name: the message can name the recipient.
	constructor(readonly code: string) {
		super(`Resend refused the mail (${code}).`);
	}
}

export async function sendResend(key: string, m: ResendMail, fetcher: typeof fetch = fetch) {
	const r = await fetcher('https://api.resend.com/emails', {
		method: 'POST',
		headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
		body: JSON.stringify({
			from: m.from,
			to: [m.to],
			subject: m.subject,
			text: m.text,
			html: m.html,
			reply_to: m.replyTo,
			headers: m.headers
		}),
		signal: AbortSignal.timeout(15_000)
	});
	if (!r.ok) {
		const name = ((await r.json().catch(() => ({}))) as { name?: unknown }).name;
		throw new ResendError(
			`${r.status}${typeof name === 'string' ? ` ${name.slice(0, 60)}` : ''}`
		);
	}
}
