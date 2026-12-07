import { json } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { errorGroups } from '#lib/server/errors.ts';

// The same groups for an agent (ADR 0019's Operator): GET with accept: application/json.
export const GET = async ({ locals, url }) => {
	requireAdmin(locals);
	const errors = await errorGroups(url.searchParams.get('show') === 'all');
	return json({ at: new Date().toISOString(), errors });
};
