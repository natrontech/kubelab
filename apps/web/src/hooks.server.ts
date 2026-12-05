import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { redirect } from '@sveltejs/kit';
import { building } from '$app/env';
import { ORIGIN } from '$app/env/private';
import { auth } from '#lib/server/auth.ts';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { needsTwoFactorSetup } from '#lib/mfa.ts';
import { startMailJobs } from '#lib/server/mail-jobs.ts';

// Webhooks authenticate with signatures, not cookies.
const WEBHOOKS = ['/api/stripe/webhook', '/api/inbound'];

export const init: ServerInit = () => {
	if (!building) startMailJobs();
};

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;

	// JSON endpoints: browsers send text/plain cross-site without a preflight,
	// so check the origin instead of trusting the content type.
	if (path.startsWith('/api/') && event.request.method !== 'GET' && !WEBHOOKS.includes(path)) {
		if (event.request.headers.get('origin') !== new URL(ORIGIN).origin) {
			return new Response('Forbidden', { status: 403 });
		}
	}

	const session = await auth.api.getSession({ headers: event.request.headers });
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

	// An impersonating admin acts as the user but never changes how the user signs in,
	// and changes no settings, team or billing.
	if (
		event.locals.session?.impersonatedBy &&
		(/^\/api\/auth\/(passkey\/|two-factor\/|change-password|change-email|link-social|unlink-account|delete-user|revoke-)/.test(
			path
		) ||
			path.startsWith('/api/billing') ||
			(event.request.method === 'POST' && path.startsWith('/app/settings')))
	)
		return new Response('Not while impersonating.', { status: 403 });

	const response = await svelteKitHandler({ event, resolve, auth, building });
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	if (!path.startsWith('/c/')) response.headers.set('X-Frame-Options', 'DENY');
	return response;
};
