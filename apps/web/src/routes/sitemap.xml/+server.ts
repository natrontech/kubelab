import { ORIGIN } from '$app/env/private';
import { catalog } from '#lib/server/catalog.ts';
import { help, legal } from '#lib/server/docs.ts';
import { EXAM_PAGES } from '#lib/curriculum.ts';
import { versions } from '#lib/i18n.ts';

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
		'/newsletter',
		...legal.map((d) => `/legal/${d.slug}`)
	];
	// A page with a German version lists both URLs, each with both as alternates.
	const urls = paths
		.flatMap((p) => {
			const v = versions(p);
			if (!v.de) return [`\t<url><loc>${base}${p}</loc></url>`];
			const alt = [
				['en', v.en],
				['de', v.de],
				['x-default', v.en]
			]
				.map(([l, u]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${base}${u}"/>`)
				.join('');
			return [v.en, v.de].map((u) => `\t<url><loc>${base}${u}</loc>${alt}</url>`);
		})
		.join('\n');
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`,
		{ headers: { 'content-type': 'application/xml', 'cache-control': 'public, max-age=3600' } }
	);
};
