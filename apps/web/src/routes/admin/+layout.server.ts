import { requireAdmin } from '#lib/server/admin.ts';
import { attention } from '#lib/server/attention.ts';

// hooks.server.ts already sends non-admins away; every page and action checks again.
export const load = ({ locals, depends }) => {
	const u = requireAdmin(locals);
	depends('admin:attention');
	// Streamed: the page renders while the checks run (the gateway check waits up to 3 s).
	return { me: { name: u.name }, attention: attention().catch(() => null) };
};
