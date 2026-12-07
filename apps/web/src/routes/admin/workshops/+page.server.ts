import { requireAdmin } from '#lib/server/admin.ts';
import { workshopList } from '#lib/server/admin-read.ts';

export const load = async ({ locals }) => {
	requireAdmin(locals);
	return { workshops: await workshopList(200) };
};
