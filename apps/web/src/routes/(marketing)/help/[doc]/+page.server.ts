import { error } from '@sveltejs/kit';
import { help } from '#lib/server/docs.ts';

export const load = ({ params }) => {
	const doc = help.find((d) => d.slug === params.doc);
	if (!doc) error(404, 'This help page does not exist.');
	return { doc };
};
