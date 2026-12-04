import { requireAdmin } from '#lib/server/admin.ts';

// hooks.server.ts already sends non-admins away; every page and action checks again.
export const load = ({ locals }) => {
	const u = requireAdmin(locals);
	return { me: { name: u.name } };
};
