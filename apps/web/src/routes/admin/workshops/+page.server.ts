import { desc, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { workshop } from '#lib/server/db/schema.ts';
import { courseById } from '#lib/server/catalog.ts';
import { requireAdmin } from '#lib/server/admin.ts';

export const load = async ({ locals }) => {
	requireAdmin(locals);
	const rows = await db
		.select({
			id: workshop.id,
			title: workshop.title,
			code: workshop.code,
			courseId: workshop.courseId,
			seats: workshop.seats,
			startsAt: workshop.startsAt,
			endsAt: workshop.endsAt,
			endedAt: workshop.endedAt,
			joined: sql<number>`(select count(*) from workshop_member m where m.workshop_id = "workshop"."id" and m.role = 'learner')::int`,
			help: sql<number>`(select count(*) from help_request h where h.workshop_id = "workshop"."id" and h.status = 'open')::int`
		})
		.from(workshop)
		// Live first, then upcoming from the soonest, then ended from the latest.
		.orderBy(
			sql`case when ${workshop.endedAt} is not null or ${workshop.endsAt} <= now() then 2 when ${workshop.startsAt} <= now() then 0 else 1 end`,
			sql`case when ${workshop.endedAt} is null and ${workshop.startsAt} > now() then ${workshop.startsAt} end`,
			desc(workshop.startsAt)
		)
		.limit(200);
	return {
		workshops: rows.map((w) => ({
			...w,
			course: courseById(w.courseId)?.title ?? w.courseId,
			startsAt: w.startsAt.getTime(),
			endsAt: w.endsAt.getTime(),
			endedAt: w.endedAt?.getTime() ?? null
		}))
	};
};
