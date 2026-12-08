import { json } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { limit } from '#lib/server/api.ts';
import { answered, badge, context, create, learner, threads } from '#lib/server/support.ts';

const ua = (event: RequestEvent) => event.request.headers.get('user-agent') ?? '';

// The panel opens: the learner's threads and exactly what a new message would attach.
// ?badge: only the counts for the dot on the Help button.
export const GET = async (event) => {
	const u = learner(event);
	limit(u.id, 'support-read', 60);
	const q = event.url.searchParams;
	if (q.has('badge')) return json(await badge(u.id));
	const [list, ctx] = await Promise.all([
		threads(u.id),
		context(u.id, { page: q.get('page'), viewport: q.get('viewport'), ua: ua(event) })
	]);
	return json({ threads: list, context: ctx });
};

export const POST = (event) =>
	answered(async () => {
		const u = learner(event);
		// The panel sends a form (it may carry a screenshot); JSON still works for scripts.
		const multipart = event.request.headers.get('content-type')?.startsWith('multipart/');
		const b = multipart
			? Object.fromEntries(await event.request.formData().catch(() => new FormData()))
			: await event.request.json().catch(() => ({}));
		const id = await create(u, { ...b, ua: ua(event) });
		return { id };
	});
