import type { Handle } from '@sveltejs/kit/hooks';
import { redirect } from '@sveltejs/kit';
import { building } from '$app/env';
import { ORIGIN } from '$app/env/private';
import { auth } from '#lib/server/auth.ts';
import { svelteKitHandler } from 'better-auth/svelte-kit';

// Webhooks authenticate with signatures, not cookies.
const WEBHOOKS = ['/api/stripe/webhook', '/api/inbound'];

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

	const response = await svelteKitHandler({ event, resolve, auth, building });
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	if (!path.startsWith('/certificates/')) response.headers.set('X-Frame-Options', 'DENY');
	return response;
};
