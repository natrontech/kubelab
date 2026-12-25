import { error } from '@sveltejs/kit';
import { limit } from '#lib/server/api.ts';
import { courseById } from '#lib/server/catalog.ts';
import { paywall } from '#lib/server/events.ts';
import { WALLS, type Wall } from '#lib/paywall.ts';

/** { wall, course? } → 204: the page showed a paywall (seenWall() in lib/paywall.ts). */
export const POST = async ({ locals, request }) => {
	const u = locals.user;
	if (!u) error(401, 'Sign in first.');
	limit(u.id, 'paywall', 30);
	const b = await request.json().catch(() => ({}));
	if (!WALLS.includes(b?.wall)) error(400, 'Unknown wall.');
	const course = typeof b.course === 'string' && courseById(b.course) ? b.course : null;
	await paywall(u.id, b.wall as Wall, course);
	return new Response(null, { status: 204 });
};
