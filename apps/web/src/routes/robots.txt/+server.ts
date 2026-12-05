import { ORIGIN } from '$app/env/private';

// A route, not a static file, so the sitemap line uses the configured origin.
export const GET = () =>
	new Response(`User-agent: *\nDisallow:\n\nSitemap: ${new URL(ORIGIN).origin}/sitemap.xml\n`, {
		headers: { 'content-type': 'text/plain', 'cache-control': 'public, max-age=3600' }
	});
