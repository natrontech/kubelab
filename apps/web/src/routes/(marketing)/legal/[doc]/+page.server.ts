import { error } from '@sveltejs/kit';
import { legal } from '#lib/server/docs.ts';

export const load = ({ params }) => {
	const doc = legal.find((d) => d.slug === params.doc);
	if (!doc) error(404, 'This page does not exist.');
	return { html: doc.html, title: doc.title || params.doc };
};
