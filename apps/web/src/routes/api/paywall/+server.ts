import { error } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { subscription } from '#lib/server/db/schema.ts';
import { limit } from '#lib/server/api.ts';
import { courseById } from '#lib/server/catalog.ts';
import { dismissWallFor, paywall } from '#lib/server/events.ts';
import { WALLS, dismissible, type Wall } from '#lib/paywall.ts';

/**
 * { wall, course? } → 204: the page showed a paywall (seenWall() in lib/paywall.ts).
 * { dismiss } → 204: the learner hid an offer for good (dismissWall()).
 */
export const POST = async ({ locals, request }) => {
	const u = locals.user;
	if (!u) error(401, 'Sign in first.');
	limit(u.id, 'paywall', 30);
	const b = await request.json().catch(() => ({}));
	if (b?.dismiss !== undefined) {
		if (!dismissible(b.dismiss)) error(400, 'Unknown offer.');
		// Only the learner's own Week Passes: the dismissed list must not grow without bound.
		if (b.dismiss.startsWith('week_ended:')) {
			const [own] = await db
				.select({ id: subscription.id })
				.from(subscription)
				.where(
					and(
						eq(subscription.id, b.dismiss.slice('week_ended:'.length)),
						eq(subscription.userId, u.id),
						eq(subscription.plan, 'week')
					)
				);
			if (!own) error(400, 'Unknown offer.');
		}
		await dismissWallFor(u.id, b.dismiss);
		return new Response(null, { status: 204 });
	}
	if (!WALLS.includes(b?.wall)) error(400, 'Unknown wall.');
	const course = typeof b.course === 'string' && courseById(b.course) ? b.course : null;
	await paywall(u.id, b.wall as Wall, course);
	return new Response(null, { status: 204 });
};
