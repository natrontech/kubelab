import { createHmac, timingSafeEqual } from 'node:crypto';

/** Terminal token, same format as services/lab/internal/token. */
export function signTerminalToken(secret: string, env: string, user: string, exp: number) {
	const p = `v1:${env}:${user}:${exp}`;
	return `${Buffer.from(p).toString('base64url')}.${createHmac('sha256', secret).update(p).digest('base64url')}`;
}

/** `<id>.<HMAC>` for links in mail: the id alone cannot be guessed into a working link. */
export function signId(secret: string, purpose: string, id: string) {
	return `${id}.${createHmac('sha256', secret).update(`${purpose}:${id}`).digest('base64url')}`;
}

/** The id inside a link made by signId, or null. */
export function verifyId(secret: string, purpose: string, token: string) {
	const id = token.slice(0, token.lastIndexOf('.'));
	const a = Buffer.from(token);
	const b = Buffer.from(signId(secret, purpose, id));
	return id && a.length === b.length && timingSafeEqual(a, b) ? id : null;
}
