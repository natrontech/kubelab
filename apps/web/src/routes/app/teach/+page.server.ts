import { error, fail, redirect } from '@sveltejs/kit';
import { and, count, desc, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { poolReservation, workshop, workshopMember } from '#lib/server/db/schema.ts';
import { allCourses } from '#lib/server/catalog.ts';
import { requireUser } from '#lib/server/api.ts';
import { track } from '#lib/server/events.ts';
import { MAX_SEATS, newCode, teachable, teachScope, workshopSeats } from '#lib/server/workshop.ts';

const NOT_TEACHER =
	'Workshops are for site admins and for owners or admins of a team on the Team plan.';

const MAX_HOURS = 12;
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
			scope.orgIds.length
				? or(eq(workshop.ownerId, u.id), inArray(workshop.organizationId, scope.orgIds))
				: eq(workshop.ownerId, u.id)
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
		maxSeats: await workshopSeats(scope, scope.orgIds[0] ?? null)
	};
};

/** The browser sends ISO times from its own time zone. */
function when(iso: FormDataEntryValue | null, local: FormDataEntryValue | null) {
	const s = String(iso ?? '');
	// ponytail: without JavaScript there is no ISO field; read the local time as UTC.
	const d = s
		? new Date(s)
		: /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(String(local))
			? new Date(`${local}Z`)
			: null;
	return d && !Number.isNaN(d.getTime()) ? d : null;
}

const unique = (e: unknown) => {
	const x = e as { code?: string; cause?: { code?: string } };
	return x?.code === '23505' || x?.cause?.code === '23505';
};

export const actions = {
	create: async (event) => {
		const u = requireUser(event);
		const scope = await teachScope(u);
		if (!scope.allowed) error(403, NOT_TEACHER);
		const f = await event.request.formData();
		const title = String(f.get('title') ?? '')
			.trim()
			.slice(0, 100);
		const courseId = String(f.get('course') ?? '');
		const seats = Number(f.get('seats'));
		const startsAt = when(f.get('startsIso'), f.get('starts'));
		const endsAt = when(f.get('endsIso'), f.get('ends'));
		const values = {
			title,
			course: courseId,
			seats: String(f.get('seats') ?? ''),
			starts: String(f.get('starts') ?? ''),
			ends: String(f.get('ends') ?? '')
		};
		const bad = (field: string, error: string) => fail(400, { ...values, field, error });
		if (!title) return bad('title', 'Give the workshop a title.');
		const course = teachable(scope).find((c) => c.id === courseId);
		if (!course) return bad('course', 'Pick a course.');
		// A private course belongs to its organization. Otherwise
		// ponytail: the first organization the trainer administers; add a picker when someone has two.
		const orgId = /^org:(.+)$/.exec(course.visibility)?.[1] ?? scope.orgIds[0] ?? null;
		// One Team plan must not reserve more VMs than it pays seats for (STATUS decision, 2026-12-05).
		const limit = await workshopSeats(scope, orgId);
		if (!Number.isInteger(seats) || seats < 1 || seats > limit)
			return bad(
				'seats',
				limit < MAX_SEATS
					? `Your team has ${limit} seats, so a workshop has up to ${limit}. Add seats under Settings, Team.`
					: `Seats must be a number from 1 to ${MAX_SEATS}.`
			);
		if (!startsAt) return bad('starts', 'Enter a start date and time.');
		if (!endsAt) return bad('ends', 'Enter an end date and time.');
		if (endsAt <= startsAt) return bad('ends', 'The end must be after the start.');
		if (endsAt <= new Date()) return bad('ends', 'The end is in the past.');
		// A join code opens the course a day before the start: keep that close.
		if (startsAt.getTime() > Date.now() + 90 * 86400_000)
			return bad('starts', 'Create the workshop at most 90 days before it starts.');
		// Warm VMs run for the whole reservation: keep it to one working day.
		if (endsAt.getTime() - startsAt.getTime() > MAX_HOURS * 3600_000)
			return bad(
				'ends',
				`A workshop lasts up to ${MAX_HOURS} hours. For longer events, create one per day.`
			);

		let id = '';
		let used = 0;
		for (let i = 0; i < 5 && !id; i++) {
			try {
				id = await db.transaction(async (tx) => {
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
					const [w] = await tx
						.insert(workshop)
						.values({
							ownerId: u.id,
							organizationId: orgId,
							title,
							code: newCode(),
							courseId,
							size: 'small',
							seats,
							startsAt,
							endsAt
						})
						.returning({ id: workshop.id });
					// The trainer gets the participants' plan in the same window, for demos (planFor).
					// The role keeps them off the seat count, the progress grid and the requests.
					await tx
						.insert(workshopMember)
						.values({ workshopId: w.id, userId: u.id, role: 'instructor' });
					// The orchestrator warms these VMs from 10 minutes before startsAt.
					await tx.insert(poolReservation).values({
						workshopId: w.id,
						size: 'small',
						count: seats,
						startsAt,
						endsAt
					});
					return w.id;
				});
			} catch (e) {
				if (!unique(e)) throw e; // a code collision: try another code
			}
		}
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
