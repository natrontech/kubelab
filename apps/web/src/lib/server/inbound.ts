// Inbound support mail from Resend. The webhook carries only metadata and is signed
// with Svix: HMAC-SHA256 over "id.timestamp.body" with the base64 secret after "whsec_".
import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE = 5 * 60; // seconds, against replays

/** True if the Svix headers sign this exact raw body with the secret. */
export function verifySvix(secret: string, body: string, h: Headers, now = Date.now()) {
	const id = h.get('svix-id');
	const ts = h.get('svix-timestamp');
	const sigs = h.get('svix-signature');
	if (!id || !ts || !sigs || !/^\d+$/.test(ts)) return false;
	if (Math.abs(now / 1000 - Number(ts)) > TOLERANCE) return false;
	const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
	const want = createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest();
	return sigs.split(' ').some((s) => {
		const [v, b64] = s.split(',');
		const got = Buffer.from(b64 ?? '', 'base64');
		return v === 'v1' && got.length === want.length && timingSafeEqual(got, want);
	});
}

/**
 * True if an inbound mail goes to Spam in /admin/support instead of the inbox. Resend gives no
 * spam score: this reads what it does give, its DMARC verdict and the attachment list.
 * Nothing is dropped, and an admin moves a mail either way with one click.
 */
export function spam(m: {
	from: string;
	/** The address has a confirmed account. */
	account: boolean;
	/** An earlier message from the address is in the inbox: a conversation, or "Not spam". */
	known: boolean;
	/** pass | fail | gray (the domain enforces no policy) | unknown, undefined without an API key. */
	dmarc?: string;
	/** Files, without inline images such as a signature logo. */
	attachments: number;
}) {
	// The From domain asks receivers to refuse this mail, so the address below proves nothing.
	if (m.dmarc === 'fail') return true;
	if (m.known || m.account) return false;
	// A stranger: no address to answer, or a file we never fetch from a sender nobody vouches
	// for. A file from a sender that passes DMARC stays: a withdrawal or an order can be a PDF.
	return (
		!m.from ||
		/^(no|do[-_.]?not)[-_.]?reply/.test(m.from) ||
		(m.attachments > 0 && m.dmarc !== 'pass')
	);
}

/**
 * True if any recipient is on the domain or one of its subdomains. Natron's other products send
 * and receive through the same Resend account, and its webhook posts their mail here too.
 */
export function forUs(
	d: { to?: unknown; cc?: unknown; bcc?: unknown; received_for?: unknown },
	domain: string
) {
	return [d.to, d.cc, d.bcc, d.received_for]
		.flatMap((x) => (Array.isArray(x) ? x : []))
		.some((a) => {
			const host = address(String(a)).split('@')[1] ?? '';
			return host === domain || host.endsWith('.' + domain);
		});
}

/** The bare address from "Name <a@b>" or "a@b", lowercased; '' if none. */
export function address(from: string) {
	const m = /<([^<>\s]+@[^<>\s]+)>/.exec(from) ?? /([^<>\s]+@[^<>\s]+)/.exec(from);
	return m ? m[1].toLowerCase() : '';
}
