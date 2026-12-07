import { json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { systemChecks } from '#lib/server/system.ts';

// The same checks for an agent (ADR 0019's Operator): GET with accept: application/json.
// A browser asking for HTML gets the page.
export const GET = async ({ locals }) => {
	requireAdmin(locals);
	const checks = await systemChecks();
	const worst = (['bad', 'warn'] as const).find((l) => checks.some((c) => c.level === l)) ?? 'ok';
	return json({ at: new Date().toISOString(), worst, checks });
};
