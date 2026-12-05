import nodemailer from 'nodemailer';
import { MAIL_FROM, RESEND_API_KEY, SMTP_URL } from '$app/env/private';
import { sendResend } from '#lib/server/resend.ts';

// Production sends through Resend's HTTPS API; without a key (local dev, e2e), SMTP to Mailpit.
const transport = RESEND_API_KEY ? null : nodemailer.createTransport(SMTP_URL);

export type Mail = {
	to: string;
	subject: string;
	text: string;
	html?: string;
	replyTo?: string;
	headers?: Record<string, string>;
};

export async function send(m: Mail) {
	if (transport) await transport.sendMail({ from: MAIL_FROM, ...m });
	else await sendResend(RESEND_API_KEY!, { from: MAIL_FROM, ...m });
}

/** One plain address: no display name, no list, nothing a mailer would read as a second recipient. */
/** What to log of a failed send: the code, not the message, which can name the recipient. */
export const mailError = (e: unknown) =>
	(e as { code?: string; responseCode?: number })?.code ??
	(e as { responseCode?: number })?.responseCode ??
	'unknown';

export const isAddress = (s: string) =>
	s.length <= 254 &&
	!s.endsWith('.') &&
	/^[^\s@,;:<>"'()[\]\\]+@[^\s@,;:<>"'()[\]\\]+\.[^\s@,;:<>"'()[\]\\]+$/.test(s);

/** A plain, accessible HTML mail with one button. Blank lines in `body` start new paragraphs. */
export function layout(
	title: string,
	body: string,
	action?: { label: string; url: string },
	unsubscribe?: string
) {
	const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
	const button = action
		? `<p style="margin:28px 0"><a href="${esc(action.url)}" style="background:#0f172a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(action.label)}</a></p>`
		: '';
	return `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:-apple-system,Segoe UI,Inter,sans-serif;color:#0f172a">
<div style="max-width:520px;margin:0 auto;padding:40px 24px">
<p style="font-weight:700;font-size:18px;margin:0 0 24px">KubeLab</p>
<div style="background:#fff;border-radius:12px;padding:28px;border:1px solid #e5e7eb">
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
${body
	.split(/\n{2,}/)
	.map((p) => `<p style="line-height:1.6;margin:0 0 12px;white-space:pre-line">${esc(p)}</p>`)
	.join('')}${button}
</div>
<p style="font-size:12px;color:#64748b;margin-top:24px">KubeLab by Natron Tech AG, Bern, Switzerland.${unsubscribe ? ` <a href="${esc(unsubscribe)}" style="color:#64748b">Unsubscribe</a>` : ''}</p>
</div></body></html>`;
}
