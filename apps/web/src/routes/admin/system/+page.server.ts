import { requireAdmin } from '#lib/server/admin.ts';
import { poolScaling } from '#lib/server/scaling.ts';
import { systemChecks } from '#lib/server/system.ts';

export const load = async ({ locals }) => {
	requireAdmin(locals);
	const [checks, scaling] = await Promise.all([systemChecks(), poolScaling()]);
	return { checks, scaling, at: Date.now() };
};
