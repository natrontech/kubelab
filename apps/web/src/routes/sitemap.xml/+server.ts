import { ORIGIN } from '$app/env/private';
import { catalog } from '#lib/server/catalog.ts';
import { help, legal } from '#lib/server/docs.ts';
import { EXAM_PAGES } from '#lib/curriculum.ts';

// Public pages only. Certificates (/c/...) stay out: they are noindex.
export const GET = () => {
	const base = new URL(ORIGIN).origin;
	const paths = [
		'/',
		'/pricing',
		'/workshops',
		...EXAM_PAGES.map((e) => `/${e}`),
		'/courses',
		...catalog().flatMap((c) => [
			`/courses/${c.id}`,
			...c.exercises.map((e) => `/courses/${e.id}`)
		]),
		'/help',
		...help.map((d) => `/help/${d.slug}`),
		'/changelog',
		...legal.map((d) => `/legal/${d.slug}`)
	];
	const urls = paths.map((p) => `\t<url><loc>${base}${p}</loc></url>`).join('\n');
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
		{ headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=3600' } }
	);
};
