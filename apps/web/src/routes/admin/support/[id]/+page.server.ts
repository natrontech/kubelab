import { error } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { refused, replySupport, setSupportStatus } from '#lib/server/admin-act.ts';
import { SUPPORT_STATUSES, supportThread } from '#lib/server/admin-read.ts';

export const load = async ({ locals, params }) => {
	requireAdmin(locals);
	const m = await supportThread(params.id);
	if (!m) error(404, 'This message no longer exists.');
	return { m, statuses: SUPPORT_STATUSES };
};

export const actions = {
	status: async ({ locals, params, request }) => {
		const admin = requireAdmin(locals);
		const status = String((await request.formData()).get('status') ?? '');
		try {
			await setSupportStatus(admin.id, params.id, status);
		} catch (e) {
			return refused(e);
		}
		return { done: 'Status saved.' };
	},
	reply: async ({ locals, params, request }) => {
		const admin = requireAdmin(locals);
		const text = String((await request.formData()).get('text') ?? '');
		try {
			await replySupport(admin.id, params.id, text);
		} catch (e) {
			return refused(e);
		}
		return { done: 'Reply sent. The learner sees it in the app.' };
	}
};
