import { and, eq, inArray } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { member } from '#lib/server/db/schema.ts';

export const load = async ({ locals }) => {
	const [m] = await db
		.select({ id: member.id })
		.from(member)
		.where(and(eq(member.userId, locals.user!.id), inArray(member.role, ['owner', 'admin'])))
		.limit(1);
	return { teamAdmin: !!m };
};
