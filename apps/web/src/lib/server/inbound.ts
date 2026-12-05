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

/** The bare address from "Name <a@b>" or "a@b", lowercased; '' if none. */
export function address(from: string) {
	const m = /<([^<>\s]+@[^<>\s]+)>/.exec(from) ?? /([^<>\s]+@[^<>\s]+)/.exec(from);
	return m ? m[1].toLowerCase() : '';
}
