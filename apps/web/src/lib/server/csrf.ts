// SvelteKit's origin check for form posts (kit/src/runtime/server/csrf.js), run in
// hooks.server.ts instead of by SvelteKit (vite.config.ts: trustedOrigins ['*']) so that
// one request can skip it: RFC 8058 one-click unsubscribe, which mail providers POST without
// an Origin header. It runs only these pages' default actions, which act on nothing but the
// signed token in the URL. A `?/name` key would pick another action or a remote form, so
// any such key keeps the check.
export const ONE_CLICK = ['/newsletter/unsubscribe', '/mail/unsubscribe', '/de/mail/unsubscribe'];
// OAuth endpoints that Claude's servers and Claude Code call without an Origin (ADR 0022). They
// authenticate by the body (a code with its PKCE verifier, a refresh token), never by a cookie.
export const OAUTH_NO_ORIGIN = ['/api/auth/oauth2/token', '/api/auth/oauth2/revoke'];

const MUTATING = ['POST', 'PUT', 'PATCH', 'DELETE'];
// Content types a browser sends cross-site without a preflight, as in SvelteKit 3.4.
const UNCHECKED = [
	'application/x-www-form-urlencoded',
	'multipart/form-data',
	'text/plain',
	'application/x-sveltekit-formdata',
	'text/ping'
];

/** True when SvelteKit would refuse this request as a cross-site form submission. */
export function crossSiteForm(request: Request, url: URL) {
	const type = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
	return (
		MUTATING.includes(request.method) &&
		(!type || UNCHECKED.includes(type)) &&
		request.headers.get('origin') !== url.origin &&
		!OAUTH_NO_ORIGIN.includes(url.pathname) &&
		!(
			ONE_CLICK.includes(url.pathname) &&
			![...url.searchParams.keys()].some((k) => k.startsWith('/'))
		)
	);
}
