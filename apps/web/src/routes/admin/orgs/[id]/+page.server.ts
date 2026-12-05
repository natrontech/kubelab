import { error } from '@sveltejs/kit';
import { org, requireAdmin } from '#lib/server/admin.ts';

export const load = async ({ locals, params }) => {
	requireAdmin(locals);
	const o = params.id.length <= 100 ? await org(params.id) : null;
	if (!o) error(404, 'No organization with this ID.');
	return o;
};
