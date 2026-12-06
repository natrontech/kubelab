import { error } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import { legal, legalDe } from '#lib/server/docs.ts';

export const load = ({ params }) => {
	const doc = (getLocale() === 'de' ? legalDe : legal).find((d) => d.slug === params.doc);
	if (!doc) error(404, 'This page does not exist.');
	return { html: doc.html, title: doc.title || params.doc };
};
