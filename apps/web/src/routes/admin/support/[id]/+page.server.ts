import { error } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { refused, replySupport, supportStatusForm } from '#lib/server/admin-act.ts';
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
		try {
			return await supportStatusForm(admin.id, params.id, await request.formData());
		} catch (e) {
			return refused(e);
		}
	},
	reply: async ({ locals, params, request }) => {
		const admin = requireAdmin(locals);
		const text = String((await request.formData()).get('text') ?? '');
		try {
			return {
				done: (await replySupport(admin.id, params.id, text))
					? 'Reply sent by mail.'
					: 'Reply sent. The learner sees it in the app.'
			};
		} catch (e) {
			return refused(e);
		}
	}
};
