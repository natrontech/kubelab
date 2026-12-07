import { db } from '#lib/server/db/index.ts';
import { userPref } from '#lib/server/db/schema.ts';
import { highlights } from '#lib/server/highlights.ts';

// The learner opened "What's new" or dismissed its card: everything up to the newest
// highlight counts as seen, on every device.
export const POST = async ({ locals }) => {
	const seen = highlights[0]?.date;
	if (seen)
		await db
			.insert(userPref)
			.values({ userId: locals.user!.id, whatsNewSeen: seen })
			.onConflictDoUpdate({ target: userPref.userId, set: { whatsNewSeen: seen } });
	return new Response(null, { status: 204 });
};
