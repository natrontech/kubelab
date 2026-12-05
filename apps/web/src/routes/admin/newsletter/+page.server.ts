import { fail } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { track } from '#lib/server/events.ts';
import { counts, sendIssue, sendToAll } from '#lib/server/newsletter.ts';

export const load = async ({ locals }) => {
	requireAdmin(locals);
	return { counts: await counts() };
};

async function issue(request: Request) {
	const f = await request.formData();
	return {
		subject: String(f.get('subject') ?? '')
			.trim()
			.slice(0, 200),
		body: String(f.get('body') ?? '')
			.trim()
			.slice(0, 20_000),
		sure: f.get('sure') === 'yes'
	};
}

export const actions = {
	test: async ({ locals, request }) => {
		const admin = requireAdmin(locals);
		const i = await issue(request);
		if (!i.subject || !i.body) return fail(400, { ...i, error: 'Write a subject and a text.' });
		await sendIssue(admin.email, null, i.subject, i.body);
		return { ...i, done: `Sent a test to ${admin.email}.` };
	},
	send: async ({ locals, request }) => {
		const admin = requireAdmin(locals);
		const i = await issue(request);
		if (!i.subject || !i.body) return fail(400, { ...i, error: 'Write a subject and a text.' });
		if (!i.sure) return fail(400, { ...i, error: 'Send a test first, then tick the box.' });
		const sent = await sendToAll(i.subject, i.body);
		if (sent === null) return fail(409, { ...i, error: 'A send is already running.' });
		await track('newsletter_issue', admin.id, { sent });
		return { done: `Sent to ${sent} subscriber${sent === 1 ? '' : 's'}.` };
	}
};
