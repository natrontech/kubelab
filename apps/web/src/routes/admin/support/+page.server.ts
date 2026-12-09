import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FEEDBACK_DIR } from '$app/env/private';
import { requireAdmin } from '#lib/server/admin.ts';
import { refused, supportStatusForm } from '#lib/server/admin-act.ts';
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
	const show = url.searchParams.get('show');
	const view = show === 'all' || show === 'spam' ? show : 'todo';
	const page = Math.max(1, Math.floor(Number(url.searchParams.get('page')) || 1));
	const [inbox, notes] = await Promise.all([
		supportMessages(view, PAGE, (page - 1) * PAGE),
		feedback()
	]);
	const pages = Math.max(1, Math.ceil(inbox.total / PAGE));
	return { ...inbox, view, page, pages, notes, statuses: SUPPORT_STATUSES, at: Date.now() };
};

export const actions = {
	status: async ({ locals, request }) => {
		const admin = requireAdmin(locals);
		const f = await request.formData();
		try {
			return await supportStatusForm(admin.id, String(f.get('id') ?? ''), f);
		} catch (e) {
			return refused(e);
		}
	}
};
