import { sequence, type Handle, type ServerInit } from '@sveltejs/kit/hooks';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { redirect } from '@sveltejs/kit';
import { building, dev } from '$app/env';
import { ORIGIN } from '$app/env/private';
import { auth } from '#lib/server/auth.ts';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { needsTwoFactorSetup } from '#lib/mfa.ts';
import { startMailJobs } from '#lib/server/mail-jobs.ts';
import { startRetentionJob } from '#lib/server/account.ts';
import { crossSiteForm } from '#lib/server/csrf.ts';

// Webhooks authenticate with signatures, not cookies.
const WEBHOOKS = ['/api/stripe/webhook', '/api/inbound'];
const IMPERSONATION_MS = 60 * 60_000;
const IMPERSONATION_WRITES = ['/app/stop-impersonating', '/api/auth/sign-out'];

export const init: ServerInit = () => {
	if (building) return;
	startMailJobs();
	startRetentionJob();
};

// SvelteKit's form origin check with the one-click unsubscribe exception (csrf.ts).
// Like SvelteKit, it skips the dev server.
const origin: Handle = ({ event, resolve }) =>
	!dev && crossSiteForm(event.request, event.url)
		? new Response(`Cross-site ${event.request.method} form submissions are forbidden`, {
				status: 403
			})
		: resolve(event);

// Sets the language for the request from the URL and writes it into <html lang>.
const language: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ locale }) =>
		resolve(event, { transformPageChunk: ({ html }) => html.replace('%lang%', locale) })
	);

const app: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;

	// JSON endpoints: browsers send text/plain cross-site without a preflight,
	// so check the origin instead of trusting the content type.
	if (path.startsWith('/api/') && event.request.method !== 'GET' && !WEBHOOKS.includes(path)) {
		if (event.request.headers.get('origin') !== new URL(ORIGIN).origin) {
			return new Response('Forbidden', { status: 403 });
		}
	}

	// Organizations change only through our form actions: they enforce seats.
	if (path.startsWith('/api/auth/organization/'))
		return new Response('Not Found', { status: 404 });
	// Roles change only through set-role and two-factor only through its own endpoints;
	// update-user writes any field and skips their checks.
	const bare = path.replace(/\/+$/, ''); // a trailing slash must not slip past
	if (bare === '/api/auth/admin/update-user') return new Response('Not Found', { status: 404 });
	// remove-user skips the lab stop, the Stripe cancel and the cleanup of purgeAccount.
	if (bare === '/api/auth/admin/remove-user') return new Response('Not Found', { status: 404 });
	// With a session and the password, these hand out the TOTP secret or fresh backup codes,
	// which would let a thief keep two-factor for good (ADR 0011). The rest are password
	// checks our form actions do themselves, with a per-user limit.
	if (
		[
			'/api/auth/two-factor/get-totp-uri',
			'/api/auth/two-factor/generate-backup-codes',
			'/api/auth/verify-password',
			'/api/auth/change-password',
			'/api/auth/set-password'
		].includes(bare)
	)
		return new Response('Not Found', { status: 404 });

	let session = await auth.api.getSession({ headers: event.request.headers });
	// Impersonation lasts one hour, also when the session refresh would extend it.
	if (
		session?.session.impersonatedBy &&
		Date.now() - +new Date(session.session.createdAt) > IMPERSONATION_MS
	) {
		await (await auth.$context).internalAdapter.deleteSession(session.session.token);
		session = null;
	}
	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;
	}

	if ((path.startsWith('/app') || path.startsWith('/admin')) && !event.locals.user) {
		redirect(303, `/login?next=${encodeURIComponent(path + event.url.search)}`);
	}
	if (path.startsWith('/admin') && event.locals.user?.role !== 'admin') {
		redirect(303, '/app');
	}
	// Admins need two-factor on, for the console and for Better Auth's admin API.
	if (event.locals.user && needsTwoFactorSetup(event.locals.user)) {
		if (path.startsWith('/admin')) redirect(303, '/app/settings/security?required=admin');
		if (path.startsWith('/api/auth/admin/'))
			return new Response('Turn on two-factor sign-in first.', { status: 403 });
	}

	// An impersonating admin looks, nothing more: no writes and no auth API besides
	// reading the session, so no sign-in method, token, setting, team or bill changes.
	if (event.locals.session?.impersonatedBy) {
		const read = event.request.method === 'GET' || event.request.method === 'HEAD';
		const ok = read
			? !path.startsWith('/api/auth/') || path === '/api/auth/get-session'
			: IMPERSONATION_WRITES.includes(path);
		if (!ok) return new Response('Not while impersonating.', { status: 403 });
	}

	const response = await svelteKitHandler({ event, resolve, auth, building });
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	if (!path.startsWith('/c/')) response.headers.set('X-Frame-Options', 'DENY');
	// ponytail: no includeSubDomains or preload; both are hard to undo, so the owner decides.
	if (event.url.protocol === 'https:')
		response.headers.set('Strict-Transport-Security', 'max-age=31536000');
	return response;
};

export const handle = sequence(origin, language, app);
