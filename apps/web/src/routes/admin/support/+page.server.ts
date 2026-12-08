import { fail } from '@sveltejs/kit';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { FEEDBACK_DIR } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { supportMessage } from '#lib/server/db/schema.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import { SUPPORT_STATUSES, supportMessages } from '#lib/server/admin-read.ts';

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
	const [inbox, notes] = await Promise.all([supportMessages(all, LIMIT), feedback()]);
	return { ...inbox, all, notes, statuses: SUPPORT_STATUSES };
};

export const actions = {
	status: async ({ locals, request }) => {
		const admin = requireAdmin(locals);
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const status = String(f.get('status') ?? '');
		if (!/^[0-9a-f-]{36}$/i.test(id) || !SUPPORT_STATUSES.includes(status))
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
