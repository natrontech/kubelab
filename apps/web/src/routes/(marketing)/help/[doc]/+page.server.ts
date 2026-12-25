import { error } from '@sveltejs/kit';
import { help, helpNarrow } from '#lib/server/docs.ts';
import { narrowFor } from '#lib/server/marketing.ts';

export const load = ({ params, locals }) => {
	const doc = (narrowFor(locals.user) ? helpNarrow : help).find((d) => d.slug === params.doc);
	if (!doc) error(404, 'This help page does not exist.');
	return { doc };
};
