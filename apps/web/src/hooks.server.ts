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
import { track } from '#lib/server/events.ts';
import { germanRoute, href } from '#lib/i18n.ts';

// Better Auth's codes for a confirmation token that is expired, wrong or for a gone account.
const LINK_ERRORS = ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'USER_NOT_FOUND', 'INVALID_USER'];
// Pages that read ?error= themselves (sign-in links, password resets).
const AUTH_PAGE =
	/^\/(login|signup|check-email|confirm-email|forgot-password|reset-password|two-factor|sign-in-link)$/;

const LINK_PAGES: Record<string, string> = {
	'/api/auth/verify-email': '/confirm-email',
	'/api/auth/magic-link/verify': '/sign-in-link'
};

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
		resolve(event, {
			transformPageChunk: ({ html }) => html.replace('%lang%', locale),
			// The headline and body fonts, so the first paint does not swap fonts. Latin covers umlauts.
			preload: ({ type, path }) =>
				type === 'js' ||
				type === 'css' ||
				(type === 'font' && /(inter|bricolage-grotesque)-latin-wght-normal/.test(path))
		})
	);

const app: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	// SvelteKit routes on the decoded path (/%61dmin reaches /admin), Better Auth on the
	// raw one. Page and API guards use this; the /api/auth/ checks below keep `path`.
	let page: string;
	try {
		page = decodeURI(path);
	} catch {
		return new Response('Bad Request', { status: 400 });
	}

	// JSON endpoints: browsers send text/plain cross-site without a preflight,
	// so check the origin instead of trusting the content type.
	if (page.startsWith('/api/') && event.request.method !== 'GET' && !WEBHOOKS.includes(path)) {
		if (event.request.headers.get('origin') !== new URL(ORIGIN).origin) {
			return new Response('Forbidden', { status: 403 });
		}
	}

	// Organizations change only through our form actions: they enforce seats.
	if (path.startsWith('/api/auth/organization/'))
		return new Response('Not Found', { status: 404 });
	// Two-factor changes only through its own endpoints.
	const bare = path.replace(/\/+$/, ''); // a trailing slash must not slip past
	// Admin actions run in-process (auth.api) from /admin form actions, which add the lab stop,
	// the audit event and the checks. Over HTTP, set-user-password would sign an admin in as a
	// learner with write access, and remove-user would skip purgeAccount.
	if (path.startsWith('/api/auth/admin/')) return new Response('Not Found', { status: 404 });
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

	// The mails link to pages with a button (confirm-email, sign-in-link). A token request from
	// elsewhere (another site, a mail client, a scanner) goes to that page instead: a link on
	// another site signs nobody in (login CSRF), and a scanner leaves the token for the click.
	// Browsers without Sec-Fetch-Site pass as before.
	const button = LINK_PAGES[bare];
	const site = event.request.headers.get('sec-fetch-site');
	if (button && site && site !== 'same-origin') redirect(303, `${button}${event.url.search}`);

	let session = await auth.api.getSession({ headers: event.request.headers });
	// Impersonation lasts one hour, also when the session refresh would extend it.
	if (
		session?.session.impersonatedBy &&
		Date.now() - +new Date(session.session.createdAt) > IMPERSONATION_MS
	) {
		await (await auth.$context).internalAdapter.deleteSession(session.session.token);
		await track('admin_impersonate_stop', session.session.impersonatedBy, {
			user: session.user.id,
			timeout: true
		});
		session = null;
	}
	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;
	}

	// A confirmation link that failed comes back as ?error= on its callback URL (/app,
	// /pricing). Signed out, that page would say nothing: the confirm page explains.
	const linkError = event.url.searchParams.get('error') ?? '';
	if (
		!event.locals.user &&
		LINK_ERRORS.includes(linkError) &&
		!AUTH_PAGE.test(germanRoute(page) ?? page)
	)
		redirect(303, href(`/confirm-email?error=${linkError}`));

	if ((page.startsWith('/app') || page.startsWith('/admin')) && !event.locals.user) {
		redirect(303, `/login?next=${encodeURIComponent(page + event.url.search)}`);
	}
	if (page.startsWith('/admin') && event.locals.user?.role !== 'admin') {
		redirect(303, '/app');
	}
	// Admins need two-factor on for the console.
	if (page.startsWith('/admin') && event.locals.user && needsTwoFactorSetup(event.locals.user))
		redirect(303, '/app/settings/security?required=admin');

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
