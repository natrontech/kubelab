import { m } from '#lib/paraglide/messages.js';

// Sign-in strength rules (ADR 0011). Better Auth asks for the second factor only
// after a password sign-in, so for accounts with two-factor on only these auth paths
// may create a session. Anything else, also a plugin added later, is refused.
const STRONG = [
	'/sign-in/email', // the two-factor plugin swaps this session for a code challenge
	'/two-factor/verify-totp',
	'/two-factor/verify-backup-code',
	'/passkey/verify-authentication',
	'/change-password', // needs a session and the password
	'/admin/impersonate-user' // admin-only, gated in hooks.server.ts
];
// An admin without two-factor proves the mailbox (or holds a passkey) first, so a
// leaked password cannot enroll. Never the password or a social account alone, and
// no path a plugin adds later.
const ADMIN_FIRST = [
	'/sign-in/email-otp',
	'/magic-link/verify',
	'/verify-email',
	'/passkey/verify-authentication',
	'/change-password'
];
const has = (list: string[], path: string) =>
	list.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p));

export type Who = { role?: string | null; twoFactorEnabled?: boolean | null };

/** Why a session on this auth path is refused, or '' if it may be created. */
export function refusedSession(path: string, u: Who) {
	if (u.twoFactorEnabled) return has(STRONG, path) ? '' : 'two-factor';
	if (u.role === 'admin' && !has(ADMIN_FIRST, path)) return 'admin-email-first';
	return '';
}

/** Admins need two-factor on before they reach /admin. */
export const needsTwoFactorSetup = (u: Who) => u.role === 'admin' && !u.twoFactorEnabled;

/** What the login page says for an `error` query param from a redirect flow. */
export function signInError(code: string | null) {
	if (!code) return '';
	// Our session hook refused the session: the account has two-factor on.
	if (code === 'failed_to_create_session' || code === 'unable_to_create_session')
		return m.auth_err_two_factor();
	// A sign-in link that expired (5 minutes) or was used already.
	if (code === 'INVALID_TOKEN') return `${m.auth_link_expired()} ${m.sign_in_link_new()}`;
	return m.auth_err_sign_in();
}

/** The error code of a Better Auth client error; not every error type has one. */
export const codeOf = (e: object | null | undefined) => (e && 'code' in e ? String(e.code) : '');

/** Carries a two-factor code where the Better Auth client sets the body itself (passkey registration). */
export const CODE_HEADER = 'x-two-factor-code';
