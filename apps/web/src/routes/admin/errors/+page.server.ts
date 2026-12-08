import { fail } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { errorGroups } from '#lib/server/errors.ts';

const PAGE = 25;

export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const all = url.searchParams.get('show') === 'all';
	// ponytail: errorGroups caps at 200 rows, so paging slices in memory.
	const groups = await errorGroups(all);
	const pages = Math.max(1, Math.ceil(groups.length / PAGE));
	const page = Math.min(
		pages,
		Math.max(1, Math.floor(Number(url.searchParams.get('page')) || 1))
	);
	return {
		all,
		page,
		pages,
		total: groups.length,
		errors: groups.slice((page - 1) * PAGE, page * PAGE)
	};
};

const mark = (resolved: boolean) =>
	async function ({ locals, request }: { locals: App.Locals; request: Request }) {
		requireAdmin(locals);
		const id = String((await request.formData()).get('id') ?? '');
		if (!/^[0-9a-f-]{36}$/.test(id)) return fail(400, { message: 'Unknown error group.' });
		await db.execute(
			sql`update server_error set resolved_at = ${resolved ? sql`now()` : sql`null`} where id = ${id}`
		);
	};

export const actions = { resolve: mark(true), reopen: mark(false) };
