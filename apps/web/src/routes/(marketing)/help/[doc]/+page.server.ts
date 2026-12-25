import { error } from '@sveltejs/kit';
import { help, helpNarrow, helpWeek } from '#lib/server/docs.ts';
import { narrowFor, weekForSale } from '#lib/server/marketing.ts';

export const load = ({ params, locals }) => {
	const doc = (narrowFor(locals.user) ? helpNarrow : weekForSale() ? helpWeek : help).find(
		(d) => d.slug === params.doc
	);
	if (!doc) error(404, 'This help page does not exist.');
	return { doc };
};
