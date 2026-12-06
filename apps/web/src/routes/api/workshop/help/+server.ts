import { error, json } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { helpRequest } from '#lib/server/db/schema.ts';
import { requireUser } from '#lib/server/api.ts';
import { exerciseById } from '#lib/server/catalog.ts';
import { track } from '#lib/server/events.ts';
import { playerWorkshop } from '#lib/server/workshop.ts';
import { REQUEST_KINDS } from '#lib/workshop.ts';

/** The player polls this for the broadcast and the open requests of one exercise. */
export const GET = async (event) => {
	const u = requireUser(event);
	const exercise = event.url.searchParams.get('exercise') ?? undefined;
	return json(
		{ workshop: await playerWorkshop(u.id, exercise) },
		{ headers: { 'cache-control': 'no-store' } }
	);
};

/**
 * "Ask your trainer": stuck, a question or a problem. One open request per learner,
 * exercise and kind; a new message replaces the open one.
 */
export const POST = async (event) => {
	const u = requireUser(event);
	const body = await event.request.json().catch(() => ({}));
	const ex = typeof body.exerciseId === 'string' ? exerciseById(body.exerciseId) : undefined;
	if (!ex) error(400, 'Unknown exercise.');
	const kind = REQUEST_KINDS.find((k) => k === body.kind) ?? 'help';
	const message = String(body.message ?? '')
		.trim()
		.slice(0, 280);
	if (kind !== 'help' && !message) error(400, 'Write your question or what does not work.');
	const ws = await playerWorkshop(u.id, ex.id);
	if (!ws) return json({ message: 'You are not in a running workshop.' }, { status: 409 });
	// Only the workshop's own exercises: the console shows their titles to the trainer.
	if (ex.courseId !== ws.courseId) error(400, 'Unknown exercise.');
	if (!ws.open.includes(kind)) {
		await db
			.insert(helpRequest)
			.values({ workshopId: ws.id, userId: u.id, exerciseId: ex.id, kind, message })
			.onConflictDoNothing();
		await track('help_request', u.id, { workshop: ws.id, exercise: ex.id, kind });
	} else if (message) {
		await db
			.update(helpRequest)
			.set({ message })
			.where(
				and(
					eq(helpRequest.workshopId, ws.id),
					eq(helpRequest.userId, u.id),
					eq(helpRequest.exerciseId, ex.id),
					eq(helpRequest.kind, kind),
					eq(helpRequest.status, 'open')
				)
			);
	}
	return json({ workshop: { ...ws, open: [...new Set([...ws.open, kind])] } });
};
