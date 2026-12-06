import { db } from '#lib/server/db/index.ts';
import { event } from '#lib/server/db/schema.ts';

/**
 * An admin action's record: it must exist, so a failed insert fails the action.
 * Account deletion keeps the link to the admin (purgeAccount).
 */
export async function audit(
	name: `admin_${string}`,
	adminId: string,
	props: Record<string, unknown> = {}
) {
	await db.insert(event).values({ name, userId: adminId, props });
}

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
