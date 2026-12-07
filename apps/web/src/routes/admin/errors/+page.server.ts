import { fail } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { errorGroups } from '#lib/server/errors.ts';

export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const all = url.searchParams.get('show') === 'all';
	return { all, errors: await errorGroups(all) };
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
