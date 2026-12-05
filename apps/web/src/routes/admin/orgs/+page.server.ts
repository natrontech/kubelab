import { orgs, requireAdmin } from '#lib/server/admin.ts';

const LIMIT = 200;

// Org names, counts and plans. Member names stay on the org page.
export const load = async ({ locals }) => {
	requireAdmin(locals);
	const rows = await orgs(LIMIT + 1);
	return {
		orgs: rows.slice(0, LIMIT).map((r) => ({ ...r })),
		more: rows.length > LIMIT,
		limit: LIMIT
	};
};
