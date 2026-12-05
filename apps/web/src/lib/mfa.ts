// Sign-in strength rules. Better Auth asks for the second factor only after a
// password sign-in. Email links, email codes and social sign-in would skip it,
// so accounts with two-factor on may not use them (ADR 0011).

const ONE_FACTOR = ['/magic-link/verify', '/sign-in/email-otp', '/sign-in/social', '/callback/'];

/** True if a session created on this auth path proves only one factor. */
export const oneFactorPath = (path: string | undefined) =>
	!!path && ONE_FACTOR.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p));

/** Admins need two-factor on before they reach /admin. */
export const needsTwoFactorSetup = (u: {
	role?: string | null;
	twoFactorEnabled?: boolean | null;
}) => u.role === 'admin' && !u.twoFactorEnabled;

/** What the login page says for an `error` query param from a redirect flow. */
export function signInError(code: string | null) {
	if (!code) return '';
	// Our session hook refused the session: the account has two-factor on.
	if (code === 'failed_to_create_session' || code === 'unable_to_create_session')
		return 'This account uses two-factor sign-in. Sign in with your password and a code, or with a passkey.';
	return 'That sign-in did not work. Try again or pick another way.';
}

/** The error code of a Better Auth client error; not every error type has one. */
export const codeOf = (e: object | null | undefined) => (e && 'code' in e ? String(e.code) : '');
