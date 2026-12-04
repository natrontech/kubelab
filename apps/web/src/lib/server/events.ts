import { db } from '#lib/server/db/index.ts';
import { event } from '#lib/server/db/schema.ts';

/** Product analytics without a third party. Never put personal data in props. */
export async function track(
	name: string,
	userId: string | null,
	props: Record<string, unknown> = {}
) {
	try {
		await db.insert(event).values({ name, userId, props });
	} catch (e) {
		console.error('track failed', name, e);
	}
}
