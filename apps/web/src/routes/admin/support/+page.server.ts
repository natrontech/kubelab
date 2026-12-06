import { fail } from '@sveltejs/kit';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { count, desc, eq, inArray, sql } from 'drizzle-orm';
import { FEEDBACK_DIR } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { supportMessage } from '#lib/server/db/schema.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';

const STATUSES = ['new', 'answered', 'escalated', 'closed'];
/** Mail that still waits for us. The rest shows under All. */
const TODO = ['new', 'escalated'];

/** Notes from the feedback button (files in FEEDBACK_DIR), newest first. */
async function feedback() {
	if (!FEEDBACK_DIR) return null;
	const names = await readdir(FEEDBACK_DIR).catch(() => [] as string[]);
	const latest = names
		.filter((n) => n.endsWith('.md') && n !== 'README.md')
		.sort()
		.reverse()
		.slice(0, 50);
	return Promise.all(
		latest.map(async (name) => ({
			name,
			text: await readFile(join(FEEDBACK_DIR!, name), 'utf8')
		}))
	);
}

const LIMIT = 100;

export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const all = url.searchParams.get('show') === 'all';
	const [messages, [{ todo }], notes] = await Promise.all([
		// Open mail first: closed mail must not push an unanswered one out of the newest 100.
		db
			.select()
			.from(supportMessage)
			.where(all ? undefined : inArray(supportMessage.status, TODO))
			.orderBy(sql`${supportMessage.status} = 'closed'`, desc(supportMessage.createdAt))
			.limit(LIMIT + 1),
		db
			.select({ todo: count() })
			.from(supportMessage)
			.where(inArray(supportMessage.status, TODO)),
		feedback()
	]);
	return {
		messages: messages.slice(0, LIMIT).map((m) => ({ ...m, createdAt: m.createdAt.getTime() })),
		more: messages.length > LIMIT,
		all,
		todo,
		notes,
		statuses: STATUSES
	};
};

export const actions = {
	status: async ({ locals, request }) => {
		const admin = requireAdmin(locals);
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const status = String(f.get('status') ?? '');
		if (!/^[0-9a-f-]{36}$/i.test(id) || !STATUSES.includes(status))
			return fail(400, { error: 'Pick a valid status.' });
		const saved = await db
			.update(supportMessage)
			.set({ status })
			.where(eq(supportMessage.id, id))
			.returning({ id: supportMessage.id });
		if (!saved.length) return fail(404, { error: 'This message no longer exists.' });
		await audit('admin_support_status', admin.id, { message: id, status });
		return { done: 'Status saved.' };
	}
};
