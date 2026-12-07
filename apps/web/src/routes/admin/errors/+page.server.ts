import { fail } from '@sveltejs/kit';
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { requireAdmin } from '#lib/server/admin.ts';

type Row = {
	id: string;
	route: string;
	status: number;
	name: string;
	message: string;
	count: number;
	first: number;
	last: number;
	resolved: number | null;
};

const ms = (c: string) => sql.raw(`(extract(epoch from ${c}) * 1000)::float8`);

export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const all = url.searchParams.get('show') === 'all';
	const rows = await db.execute<Row>(sql`select id, route, status, name, message, count,
		${ms('first_seen')} as first, ${ms('last_seen')} as last, ${ms('resolved_at')} as resolved
		from server_error ${all ? sql`` : sql`where resolved_at is null`}
		order by last_seen desc limit 200`);
	return { all, errors: rows.map((r) => ({ ...r })) };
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
