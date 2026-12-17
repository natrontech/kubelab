import { db } from '#lib/server/db/index.ts';
import { event } from '#lib/server/db/schema.ts';

/**
 * What an admin asked for, written before the action runs: a failed insert stops it.
 * An action that then fails still leaves its row.
 */
export async function audit(
	name: `admin_${string}`,
	adminId: string,
	props: Record<string, unknown> = {},
	// A transaction, when the row should go only if the action succeeds.
	q: Pick<typeof db, 'insert'> = db
) {
	await q.insert(event).values({ name, userId: adminId, props });
	// One line for the central log (ADR 0024). The row above holds the details.
	console.info(JSON.stringify({ audit: name, admin: adminId }));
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
