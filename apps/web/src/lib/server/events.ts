import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { event } from '#lib/server/db/schema.ts';
import type { Wall } from '#lib/paywall.ts';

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

/**
 * A learner met a paywall: one paywall_view per user, wall and UTC day, for the Paywall
 * block on /admin/insights. `course` is a course id, or null where the wall has none.
 */
export async function paywall(userId: string, wall: Wall, course: string | null = null) {
	try {
		const props = JSON.stringify({ wall, course });
		// The lock makes a second request for the same wall wait, and its insert then sees
		// the first row: READ COMMITTED takes a new snapshot per statement.
		await db.transaction(async (tx) => {
			await tx.execute(
				sql`select pg_advisory_xact_lock(hashtext(${`paywall:${userId}:${wall}`}))`
			);
			await tx.execute(sql`insert into ${event} (name, user_id, props)
				select 'paywall_view', ${userId}, ${props}::jsonb
				where not exists (select 1 from ${event} where name = 'paywall_view' and user_id = ${userId}
					and props->>'wall' = ${wall}
					and created_at >= date_trunc('day', now(), 'UTC'))`);
		});
	} catch (e) {
		console.error('track failed', 'paywall_view', e);
	}
}
