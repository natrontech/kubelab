import { requireAdmin } from '#lib/server/admin.ts';
import { poolDecisions } from '#lib/server/scaling.ts';
import { systemChecks } from '#lib/server/system.ts';

export const load = async ({ locals }) => {
	requireAdmin(locals);
	const [checks, decisions] = await Promise.all([systemChecks(), poolDecisions()]);
	return { checks, decisions, at: Date.now() };
};
