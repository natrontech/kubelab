import { error, fail, redirect } from '@sveltejs/kit';
import { and, count, desc, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { workshop } from '#lib/server/db/schema.ts';
import { allCourses } from '#lib/server/catalog.ts';
import { requireUser } from '#lib/server/api.ts';
import { track } from '#lib/server/events.ts';
import {
	assigned,
	insertWorkshop,
	readWorkshopForm,
	teachable,
	teachScope,
	withCode,
	workshopSeats
} from '#lib/server/workshop.ts';

const NOT_TEACHER =
	'Workshops are for site admins and for owners or admins of a team on the Team plan.';

const OPEN_MAX = 3;
const CAPPED = 'capped';
const FULL = 'full';
const WARM = 10 * 60_000;

export const load = async ({ locals }) => {
	const u = locals.user!;
	const scope = await teachScope(u);
	if (!scope.allowed) error(403, NOT_TEACHER);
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
			joined: sql<number>`(select count(*) from workshop_member m where m.workshop_id = "workshop"."id" and m.role = 'learner')::int`
		})
		.from(workshop)
		.where(
			or(
				eq(workshop.ownerId, u.id),
				scope.orgIds.length ? inArray(workshop.organizationId, scope.orgIds) : undefined,
				scope.trainer ? assigned(u.id) : undefined
			)
		)
		.orderBy(desc(workshop.startsAt))
		.limit(100);
	return {
		workshops: rows.map((w) => ({
			...w,
			course: allCourses().find((c) => c.id === w.courseId)?.title ?? w.courseId,
			startsAt: w.startsAt.getTime(),
			endsAt: w.endsAt.getTime(),
			endedAt: w.endedAt?.getTime() ?? null
		})),
		courses: teachable(scope).map((c) => ({ id: c.id, title: c.title })),
		create: scope.create,
		maxSeats: await workshopSeats(scope, scope.orgIds[0] ?? null)
	};
};

export const actions = {
	create: async (event) => {
		const u = requireUser(event);
		const scope = await teachScope(u);
		if (!scope.create) error(403, NOT_TEACHER);
		const f = await event.request.formData();
		const courses = teachable(scope);
		// A private course belongs to its organization. Otherwise
		// ponytail: the first organization the trainer administers; add a picker when someone has two.
		const course = courses.find((c) => c.id === String(f.get('course') ?? ''));
		const orgId =
			(course && /^org:(.+)$/.exec(course.visibility)?.[1]) ?? scope.orgIds[0] ?? null;
		// One Team plan must not reserve more VMs than it pays seats for (STATUS decision, 2026-12-05).
		const limit = await workshopSeats(scope, orgId);
		const r = readWorkshopForm(f, courses, limit);
		if ('error' in r) return r.error;
		const { title, courseId, seats, startsAt, endsAt, values } = r;
		const bad = (field: string, error: string) => fail(400, { ...values, field, error });

		let used = 0;
		const id = await withCode(() =>
			db.transaction(async (tx) => {
				// Each workshop keeps warm VMs: cap what one trainer can reserve. Site admins
				// run public workshops. The lock keeps parallel requests from passing together.
				if (!scope.admin) {
					await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${u.id}))`);
					const [open] = await tx
						.select({ n: count() })
						.from(workshop)
						.where(
							and(
								eq(workshop.ownerId, u.id),
								isNull(workshop.endedAt),
								gt(workshop.endsAt, new Date())
							)
						);
					if (open.n >= OPEN_MAX) return CAPPED;
					// The seats cap the team, not each workshop: workshops at the same time share them.
					if (orgId) {
						await tx.execute(
							sql`SELECT pg_advisory_xact_lock(hashtext(${`seats:${orgId}`}))`
						);
						const [busy] = await tx
							.select({
								n: sql<number>`coalesce(sum(${workshop.seats}), 0)::int`
							})
							.from(workshop)
							.where(
								and(
									eq(workshop.organizationId, orgId),
									isNull(workshop.endedAt),
									// The orchestrator reserves seats from 10 minutes before the start.
									lt(workshop.startsAt, new Date(endsAt.getTime() + WARM)),
									gt(workshop.endsAt, new Date(startsAt.getTime() - WARM))
								)
							);
						used = busy.n;
						if (used + seats > limit) return FULL;
					}
				}
				// The trainer gets the participants' plan in the same window, for demos (planFor).
				return insertWorkshop(tx, {
					ownerId: u.id,
					organizationId: orgId,
					title,
					courseId,
					seats,
					startsAt,
					endsAt,
					instructors: [u.id]
				});
			})
		);
		if (id === CAPPED)
			return bad(
				'title',
				`Trainers keep up to ${OPEN_MAX} upcoming workshops. Create the next one when one has ended, or write to us.`
			);
		if (id === FULL)
			return bad(
				'seats',
				used < limit
					? `Other workshops of your team use ${used} of its ${limit} seats at that time. Seats count from 10 minutes before each start. This one can have up to ${limit - used}.`
					: `Other workshops of your team use all ${limit} seats at that time. Seats count from 10 minutes before each start. Pick another time, or add seats under Settings, Team.`
			);
		if (!id) return bad('title', 'Could not create the workshop. Try again.');
		await track('workshop_create', u.id, { workshop: id, seats });
		redirect(303, `/app/teach/${id}`);
	}
};
