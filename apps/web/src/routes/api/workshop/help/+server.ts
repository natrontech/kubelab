import { error, json } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { helpRequest } from '#lib/server/db/schema.ts';
import { requireUser } from '#lib/server/api.ts';
import { exerciseById } from '#lib/server/catalog.ts';
import { track } from '#lib/server/events.ts';
import { playerWorkshop } from '#lib/server/workshop.ts';

/** The player polls this for the broadcast and the help state of one exercise. */
export const GET = async (event) => {
	const u = requireUser(event);
	const exercise = event.url.searchParams.get('exercise') ?? undefined;
	return json(
		{ workshop: await playerWorkshop(u.id, exercise) },
		{ headers: { 'cache-control': 'no-store' } }
	);
};

/** "Ask for help": one open request per learner and exercise. */
export const POST = async (event) => {
	const u = requireUser(event);
	const body = await event.request.json().catch(() => ({}));
	const ex = typeof body.exerciseId === 'string' ? exerciseById(body.exerciseId) : undefined;
	if (!ex) error(400, 'Unknown exercise.');
	const ws = await playerWorkshop(u.id, ex.id);
	if (!ws) return json({ message: 'You are not in a running workshop.' }, { status: 409 });
	// Only the workshop's own exercises: the console shows their titles to the trainer.
	if (ex.courseId !== ws.courseId) error(400, 'Unknown exercise.');
	if (!ws.helpOpen) {
		await db.insert(helpRequest).values({
			workshopId: ws.id,
			userId: u.id,
			exerciseId: ex.id,
			message: String(body.message ?? '')
				.trim()
				.slice(0, 280)
		});
		await track('help_request', u.id, { workshop: ws.id, exercise: ex.id });
	}
	return json({ workshop: { ...ws, helpOpen: true } });
};
