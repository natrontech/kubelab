import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FEEDBACK_DIR } from '$app/env/private';
import { requireAdmin } from '#lib/server/admin.ts';
import { refused, setSupportStatus } from '#lib/server/admin-act.ts';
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

const PAGE = 25;

export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const all = url.searchParams.get('show') === 'all';
	const page = Math.max(1, Math.floor(Number(url.searchParams.get('page')) || 1));
	const [inbox, notes] = await Promise.all([
		supportMessages(all, PAGE, (page - 1) * PAGE),
		feedback()
	]);
	const pages = Math.max(1, Math.ceil(inbox.total / PAGE));
	return { ...inbox, all, page, pages, notes, statuses: SUPPORT_STATUSES };
};

export const actions = {
	status: async ({ locals, request }) => {
		const admin = requireAdmin(locals);
		const f = await request.formData();
		const id = String(f.get('id') ?? '');
		const status = String(f.get('status') ?? '');
		try {
			await setSupportStatus(admin.id, id, status);
		} catch (e) {
			return refused(e);
		}
		return { done: 'Status saved.' };
	}
};
