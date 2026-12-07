import { requireAdmin } from '#lib/server/admin.ts';
import { systemChecks } from '#lib/server/system.ts';

export const load = async ({ locals }) => {
	requireAdmin(locals);
	return { checks: await systemChecks(), at: Date.now() };
};
