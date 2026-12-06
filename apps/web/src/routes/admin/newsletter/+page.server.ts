import { fail } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import { counts, issueKey, issues, sendIssue, sendToAll } from '#lib/server/newsletter.ts';

export const load = async ({ locals }) => {
	requireAdmin(locals);
	return { counts: await counts(), issues: await issues() };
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
		sure: f.get('sure') === 'yes',
		tested: String(f.get('tested') ?? '')
	};
}

export const actions = {
	test: async ({ locals, request }) => {
		const admin = requireAdmin(locals);
		const i = await issue(request);
		if (!i.subject || !i.body) return fail(400, { ...i, error: 'Write a subject and a text.' });
		await sendIssue(admin.email, null, i.subject, i.body);
		return {
			...i,
			tested: issueKey(i.subject, i.body),
			done: `Sent a test to ${admin.email}.`
		};
	},
	send: async ({ locals, request }) => {
		const admin = requireAdmin(locals);
		const i = await issue(request);
		if (!i.subject || !i.body) return fail(400, { ...i, error: 'Write a subject and a text.' });
		if (i.tested !== issueKey(i.subject, i.body))
			return fail(400, {
				...i,
				error: 'The text changed since the last test. Send a test first.'
			});
		if (!i.sure) return fail(400, { ...i, error: 'Tick the box once the test looks right.' });
		const { sent, failed } = await sendToAll(i.subject, i.body);
		await audit('admin_newsletter_send', admin.id, { sent, failed });
		if (!sent && !failed) return { done: 'Every subscriber has this issue already.' };
		const done = `Sent to ${sent} subscriber${sent === 1 ? '' : 's'}.`;
		if (!failed) return { done };
		return fail(502, {
			...i,
			done,
			error: `${failed} failed. Send again to retry them. Nobody gets the issue twice.`
		});
	}
};
