import { ORIGIN } from '$app/env/private';

// A route, not a static file, so the sitemap line uses the configured origin.
// Signed-in areas only redirect to the login page: crawlers skip them.
export const GET = () =>
	new Response(
		`User-agent: *\nDisallow: /app/\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: ${new URL(ORIGIN).origin}/sitemap.xml\n`,
		{
			headers: { 'content-type': 'text/plain', 'cache-control': 'public, max-age=3600' }
		}
	);
