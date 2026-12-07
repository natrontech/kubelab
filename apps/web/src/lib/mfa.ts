import { m } from '#lib/paraglide/messages.js';

// Admin sign-in rules (ADR 0011). Learners sign in any way they like. An admin with a
// passkey signs in only with it. An admin without one proves the mailbox, never with a
// social account alone, and adds a passkey before /admin opens. Any other path, also one
// a plugin adds later, is refused.
const PASSKEY = ['/passkey/verify-authentication'];
const MAILBOX = ['/sign-in/email-otp', '/magic-link/verify', '/verify-email'];

export type Who = { role?: string | null; passkey: boolean };

/** Why a session on this auth path is refused, or '' if it may be created. */
export function refusedSession(path: string, u: Who) {
	if (u.role !== 'admin') return '';
	if (u.passkey) return PASSKEY.includes(path) ? '' : 'admin-passkey';
	return MAILBOX.includes(path) ? '' : 'admin-email-first';
}

/** What the login page says for an `error` query param from a redirect flow. */
export function signInError(code: string | null) {
	if (!code) return '';
	// Our session hook refused the session: an admin took a way admins cannot.
	if (code === 'failed_to_create_session' || code === 'unable_to_create_session')
		return m.auth_err_admin();
	// A sign-in link that expired (5 minutes) or was used already.
	if (code === 'INVALID_TOKEN') return `${m.auth_link_expired()} ${m.sign_in_link_new()}`;
	return m.auth_err_sign_in();
}

/** The error code of a Better Auth client error; not every error type has one. */
export const codeOf = (e: object | null | undefined) => (e && 'code' in e ? String(e.code) : '');
