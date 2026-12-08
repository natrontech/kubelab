import { limit } from '#lib/server/api.ts';
import { answer, answered, learner, thread } from '#lib/server/support.ts';

export const GET = (event) =>
	answered(async () => {
		const u = learner(event);
		limit(u.id, 'support-read', 60);
		// An admin signed in as the learner reads without marking anything read.
		return thread(u.id, event.params.id, !event.locals.session?.impersonatedBy);
	});

export const POST = (event) =>
	answered(async () => {
		const u = learner(event);
		const b = await event.request.json().catch(() => ({}));
		await answer(u.id, event.params.id, b?.text);
		return { ok: true };
	});
