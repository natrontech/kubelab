import { marked } from 'marked';
import nodemailer from 'nodemailer';
import { MAIL_FROM, RESEND_API_KEY, SMTP_URL } from '$app/env/private';
import { sendResend } from '#lib/server/resend.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/paraglide/runtime.js';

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
	// A subject is one header line, whatever a name in it holds.
	m = { ...m, subject: m.subject.replace(/[\r\n]+/g, ' ') };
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

// Mail clients drop style sheets, so each block carries its own.
const STYLE: Record<string, string> = {
	h1: 'font-size:18px;margin:28px 0 8px',
	h2: 'font-size:16px;margin:20px 0 8px',
	p: 'line-height:1.6;margin:0 0 12px',
	ul: 'line-height:1.6;margin:0 0 12px;padding-left:20px',
	ol: 'line-height:1.6;margin:0 0 12px;padding-left:20px'
};

/** Our own Markdown (the terms) as mail HTML. Trusted input only: it is not escaped. */
export const mailMarkdown = (s: string) =>
	(marked.parse(s, { async: false, gfm: true }) as string).replace(
		/<(h1|h2|p|ul|ol)>/g,
		(_, t: string) => `<${t} style="${STYLE[t]}">`
	);

/**
 * A plain, accessible HTML mail with one button. Blank lines in `body` start new paragraphs.
 * `locale` sets the lang attribute and the footer; the caller writes the rest in that language.
 * `html` goes after the paragraphs as it is: pass only trusted HTML, such as `mailMarkdown`.
 */
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A code on its own line, large enough to read off a phone, and an optional line after it. */
export const codeBlock = (otp: string, after = '') =>
	`<p style="font-size:32px;font-weight:700;letter-spacing:6px;font-family:ui-monospace,Menlo,Consolas,monospace;margin:4px 0 12px">${esc(otp)}</p>` +
	(after ? `<p style="line-height:1.6;margin:0 0 12px">${esc(after)}</p>` : '');

export function layout(
	title: string,
	body: string,
	action?: { label: string; url: string },
	{
		unsubscribe,
		locale = 'en',
		html = ''
	}: { unsubscribe?: string; locale?: Locale; html?: string } = {}
) {
	// Outlook on Windows ignores padding on a link: the cell carries the fill and, through
	// mso-padding-alt, the padding there. Other clients pad the link, so all of it is clickable.
	const button = action
		? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0"><tr><td bgcolor="#0f172a" style="background:#0f172a;border-radius:8px;mso-padding-alt:12px 20px"><a href="${esc(action.url)}" style="display:inline-block;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(action.label)}</a></td></tr></table>`
		: '';
	// Many clients drop <body> styles, so a wrapper carries them. Outlook ignores max-width and
	// falls back to Times for a font stack it does not know: its conditional table and font.
	return `<!doctype html><html lang="${locale}"><head><meta name="viewport" content="width=device-width"><!--[if mso]><style>*{font-family:Arial,sans-serif!important}</style><![endif]--></head><body style="margin:0;background:#f6f7f9">
<div style="background:#f6f7f9;font-family:-apple-system,'Segoe UI',Inter,Helvetica,Arial,sans-serif;color:#0f172a;padding:40px 24px">
<!--[if mso]><table role="presentation" width="520" align="center"><tr><td><![endif]-->
<div style="max-width:520px;margin:0 auto">
<p style="font-weight:700;font-size:18px;margin:0 0 24px">KubeLab</p>
<div style="background:#fff;border-radius:12px;padding:28px;border:1px solid #e5e7eb">
<h1 style="font-size:20px;margin:0 0 12px">${esc(title)}</h1>
${body
	.split(/\n{2,}/)
	.map((p) => `<p style="line-height:1.6;margin:0 0 12px">${esc(p).replace(/\n/g, '<br>')}</p>`)
	.join('')}${html}${button}
</div>
<p style="font-size:12px;color:#64748b;margin-top:24px">${esc(m.mail_footer({}, { locale }))}${unsubscribe ? ` <a href="${esc(unsubscribe)}" style="color:#64748b">${esc(m.mail_unsubscribe({}, { locale }))}</a>` : ''}</p>
</div>
<!--[if mso]></td></tr></table><![endif]-->
</div></body></html>`;
}
