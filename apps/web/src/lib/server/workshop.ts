// Workshops: who may teach, join codes, seats, the instructor console and the
// player's view of the workshop a learner attends.
import { randomInt } from 'node:crypto';
import { error, fail } from '@sveltejs/kit';
import { and, asc, count, eq, gt, inArray, isNull, max, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import {
	checkRun,
	environment,
	exerciseProgress,
	helpRequest,
	member,
	passkey,
	poolReservation,
	subscription,
	user,
	workshop,
	workshopMember
} from '#lib/server/db/schema.ts';
import { allCourses, courseById, exerciseById } from '#lib/server/catalog.ts';
import { ACTIVE } from '#lib/server/lab.ts';
import { CODE_ALPHABET, mayManage } from '#lib/workshop.ts';

type Who = { id: string; role?: string | null };
export const MAX_SEATS = 30;
export type Workshop = typeof workshop.$inferSelect;

/**
 * The one rule for teaching: site admins, and owners or admins of an
 * organization with a live Team plan. Without the plan check, an abandoned
 * team checkout (its organization exists before payment) would make anyone a
 * trainer. Better Auth stores several roles comma-separated.
 */
export async function teachScope(u: Who) {
	const orgs = await db
		.select({ id: member.organizationId })
		.from(member)
		.where(
			and(
				eq(member.userId, u.id),
				sql`string_to_array(${member.role}, ',') && array['owner', 'admin']`,
				// The statuses that grant a plan (planFor in lab.ts).
				sql`exists (select 1 from ${subscription} where ${subscription.organizationId} = ${member.organizationId}
					and ${subscription.plan} = 'team' and ${subscription.status} in ('active', 'trialing', 'past_due')
					and ${subscription.currentPeriodEnd} > now())`
			)
		)
		// The create form and its action pick orgIds[0]: the same one both times.
		.orderBy(member.createdAt, member.organizationId);
	// Site-admin power needs a passkey, like /admin (ADR 0011).
	const admin = u.role === 'admin' && (await db.$count(passkey, eq(passkey.userId, u.id))) > 0;
	const orgIds = orgs.map((o) => o.id);
	const create = admin || orgIds.length > 0;
	// A trainer (set by a site admin) runs only the workshops assigned to them.
	const trainer = u.role === 'trainer';
	return { admin, orgIds, trainer, create, allowed: create || trainer };
}

export const mayTeach = async (u: Who) => (await teachScope(u)).allowed;

/**
 * Owned by this user. An organization's workshop stays its owner's only while they
 * administer that organization, and one without an organization (only site admins
 * create those) only while they are a site admin: a removed or demoted admin loses it.
 */
export const owned = (userId: string) =>
	sql`(${workshop.ownerId} = ${userId} and (${workshop.organizationId} is null and exists (
		select 1 from ${user} where ${user.id} = ${userId} and ${user.role} = 'admin'
		and exists (select 1 from ${passkey} where ${passkey.userId} = ${userId})) or exists (
		select 1 from ${member} where ${member.organizationId} = ${workshop.organizationId}
		and ${member.userId} = ${userId} and string_to_array(${member.role}, ',') && array['owner', 'admin'])))`;

/** Assigned trainers are instructor members of the workshop. */
export const assigned = (userId: string) =>
	sql`exists (select 1 from ${workshopMember} wm where wm.workshop_id = ${workshop.id}
		and wm.user_id = ${userId} and wm.role = 'instructor')`;

type Ex = Pick<typeof db, 'select' | 'update'>;

/**
 * Ends a former trainer's assignments: instructor rows grant the plan and the
 * course (planFor, privateCourses). Workshops they own for a team stay theirs while
 * they run the team (owned). One without a team was an admin's: it goes with the role.
 */
export const dropAssignments = (userId: string, ex: Pick<typeof db, 'execute'> = db) =>
	ex.execute(sql`delete from workshop_member wm using workshop w
		where wm.workshop_id = w.id and wm.user_id = ${userId}
		and wm.role = 'instructor' and (w.owner_id <> ${userId} or w.organization_id is null)`);

/**
 * Most seats a workshop may have: the seats of the team's live Team plan, 30 at
 * most. Site admins get 30. `now` null skips the period end, which lags behind a
 * renewal until Stripe's update arrives.
 */
export async function workshopSeats(
	s: { admin: boolean },
	orgId: string | null,
	ex: Ex = db,
	now: Date | null = new Date()
) {
	if (s.admin) return MAX_SEATS;
	if (!orgId) return 0;
	const [r] = await ex
		.select({ n: max(subscription.seats) })
		.from(subscription)
		.where(
			and(
				eq(subscription.organizationId, orgId),
				eq(subscription.plan, 'team'),
				inArray(subscription.status, ['active', 'trialing', 'past_due']),
				now ? gt(subscription.currentPeriodEnd, now) : undefined
			)
		);
	return Math.min(MAX_SEATS, r?.n ?? 0);
}

/**
 * After a Stripe update of the organization's Team plan: its open workshops keep at
 * most the new seats and reserve no more warm VMs. A canceled or unpaid plan leaves
 * 0. Only the status counts: a stale period end must never cut a paying team, since
 * nothing raises seats again. People who joined stay. Workshops of site admins
 * (teachScope's rule) keep their seats.
 */
// ponytail: clamps each workshop, not the sum of overlapping ones. Creating checks the
// sum; after a seat cut, workshops planned at the same time can exceed it until they end.
export async function clampWorkshops(orgId: string, ex: Ex = db) {
	const limit = await workshopSeats({ admin: false }, orgId, ex, null);
	const clamped = await ex
		.update(workshop)
		.set({ seats: limit })
		.where(
			and(
				eq(workshop.organizationId, orgId),
				isNull(workshop.endedAt),
				gt(workshop.endsAt, new Date()),
				gt(workshop.seats, limit),
				sql`not exists (select 1 from ${user} u where u.id = ${workshop.ownerId}
					and u.role = 'admin' and exists (select 1 from passkey p where p.user_id = u.id))`
			)
		)
		.returning({ id: workshop.id });
	if (clamped.length)
		await ex
			.update(poolReservation)
			.set({ count: limit })
			.where(
				and(
					inArray(
						poolReservation.workshopId,
						clamped.map((w) => w.id)
					),
					gt(poolReservation.count, limit)
				)
			);
}

/** Public courses, plus the private packs of the trainer's organizations. Site admins get all. */
export const teachable = (s: { admin: boolean; orgIds: string[] }) =>
	allCourses().filter(
		(c) =>
			c.visibility === 'public' ||
			s.admin ||
			s.orgIds.some((o) => c.visibility === `org:${o}`)
	);

/**
 * The owner, an admin of the workshop's organization, a site admin, or a trainer
 * assigned to it. Removing the trainer role ends the assignment's power too.
 */
export async function canManage(u: Who, w: Pick<Workshop, 'id' | 'ownerId' | 'organizationId'>) {
	if (w.ownerId === u.id) {
		const [o] = await db
			.select({ id: workshop.id })
			.from(workshop)
			.where(and(eq(workshop.id, w.id), owned(u.id)));
		if (o) return true;
	}
	const s = await teachScope(u);
	const [m] = s.trainer
		? await db
				.select({ role: workshopMember.role })
				.from(workshopMember)
				.where(and(eq(workshopMember.workshopId, w.id), eq(workshopMember.userId, u.id)))
		: [];
	return mayManage(s, u.id, w, m?.role ?? null);
}

/** A workshop for someone who may manage it. Everyone else gets a 404. */
export async function managedWorkshop(u: Who, id: string) {
	const [w] = /^[0-9a-f-]{36}$/i.test(id)
		? await db.select().from(workshop).where(eq(workshop.id, id))
		: [];
	if (!w || !(await canManage(u, w))) error(404, 'No workshop with this ID.');
	return w;
}

export function newCode() {
	const four = () =>
		Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
	return `${four()}-${four()}`;
}

export async function workshopByCode(code: string) {
	const [w] = await db.select().from(workshop).where(eq(workshop.code, code));
	return w ?? null;
}

export async function seatsTaken(workshopId: string) {
	const [r] = await db
		.select({ n: count() })
		.from(workshopMember)
		.where(and(eq(workshopMember.workshopId, workshopId), eq(workshopMember.role, 'learner')));
	return r?.n ?? 0;
}

export async function isMember(workshopId: string, userId: string) {
	const [r] = await db
		.select({ id: workshopMember.userId })
		.from(workshopMember)
		.where(and(eq(workshopMember.workshopId, workshopId), eq(workshopMember.userId, userId)));
	return Boolean(r);
}

export const hasEnded = (w: Pick<Workshop, 'endedAt' | 'endsAt'>) =>
	Boolean(w.endedAt) || w.endsAt.getTime() <= Date.now();

/**
 * Takes a seat. The row lock makes two last-seat joins wait for each other, and for End:
 * the workshop is read again under it.
 */
export async function takeSeat(w: Workshop, userId: string) {
	return db.transaction(async (tx) => {
		const [l] = await tx
			.select({ seats: workshop.seats, endedAt: workshop.endedAt, endsAt: workshop.endsAt })
			.from(workshop)
			.where(eq(workshop.id, w.id))
			.for('update');
		if (!l || hasEnded(l)) return 'ended';
		const [r] = await tx
			.select({ n: count() })
			.from(workshopMember)
			.where(and(eq(workshopMember.workshopId, w.id), eq(workshopMember.role, 'learner')));
		if ((r?.n ?? 0) >= l.seats) return 'full';
		await tx.insert(workshopMember).values({ workshopId: w.id, userId }).onConflictDoNothing();
		return 'joined';
	});
}

/**
 * The workshop a learner attends now, as the player needs it. The window
 * matches planFor in lab.ts: from a day before the start until the end.
 */
export async function playerWorkshop(userId: string, exerciseId?: string) {
	const [w] = await db
		.select({
			id: workshop.id,
			title: workshop.title,
			broadcast: workshop.broadcast,
			courseId: workshop.courseId
		})
		.from(workshopMember)
		.innerJoin(workshop, eq(workshop.id, workshopMember.workshopId))
		.where(
			and(
				eq(workshopMember.userId, userId),
				eq(workshopMember.role, 'learner'),
				isNull(workshop.endedAt),
				sql`${workshop.startsAt} - interval '1 day' < now()`,
				gt(workshop.endsAt, new Date())
			)
		)
		// Back-to-back days overlap (a workshop opens a day early): the one ending first runs now.
		.orderBy(asc(workshop.endsAt))
		.limit(1);
	if (!w) return null;
	const open = exerciseId
		? await db
				.select({ kind: helpRequest.kind })
				.from(helpRequest)
				.where(
					and(
						eq(helpRequest.workshopId, w.id),
						eq(helpRequest.userId, userId),
						eq(helpRequest.exerciseId, exerciseId),
						eq(helpRequest.status, 'open')
					)
				)
		: [];
	/** Request kinds still open for this exercise. */
	return { ...w, open: open.map((o) => o.kind) };
}
export type PlayerWorkshop = NonNullable<Awaited<ReturnType<typeof playerWorkshop>>>;

export type Cell = {
	/** done | partial | none | help */
	s: 'done' | 'partial' | 'none' | 'help';
	done: boolean;
	passed: number;
	total: number;
	/** Minutes from start to completion. */
	min: number | null;
};

/**
 * Everything the instructor console shows. Times are epoch milliseconds so the
 * page load and the JSON poll return the same shape.
 */
export async function consoleData(w: Workshop) {
	const exercises = courseById(w.courseId)?.exercises ?? [];
	const exIds = exercises.map((e) => e.id);
	// Participants get access a day before the start (playerWorkshop); so does the leaderboard.
	const opens = w.startsAt.getTime() - 86_400_000;
	const members = await db
		.select({ id: user.id, name: user.name })
		.from(workshopMember)
		.innerJoin(user, eq(user.id, workshopMember.userId))
		.where(and(eq(workshopMember.workshopId, w.id), eq(workshopMember.role, 'learner')))
		.orderBy(asc(user.name));
	const ids = members.map((m) => m.id);
	const help = await db
		.select({
			id: helpRequest.id,
			userId: helpRequest.userId,
			exerciseId: helpRequest.exerciseId,
			kind: helpRequest.kind,
			message: helpRequest.message,
			at: helpRequest.createdAt,
			name: user.name
		})
		.from(helpRequest)
		.innerJoin(user, eq(user.id, helpRequest.userId))
		.where(and(eq(helpRequest.workshopId, w.id), eq(helpRequest.status, 'open')))
		.orderBy(asc(helpRequest.createdAt));
	const live = !hasEnded(w);
	const [progress, envs, checks] = ids.length
		? await Promise.all([
				exIds.length
					? db
							.select({
								userId: exerciseProgress.userId,
								exerciseId: exerciseProgress.exerciseId,
								passed: exerciseProgress.checksPassed,
								total: exerciseProgress.checksTotal,
								xp: exerciseProgress.xp,
								hints: exerciseProgress.hintsUsed,
								solution: exerciseProgress.solutionViewed,
								startedAt: exerciseProgress.startedAt,
								completedAt: exerciseProgress.completedAt
							})
							.from(exerciseProgress)
							.where(
								and(
									inArray(exerciseProgress.userId, ids),
									inArray(exerciseProgress.exerciseId, exIds)
								)
							)
					: [],
				// Lab state and last activity only while the workshop runs: afterwards a
				// trainer has no reason to watch when a participant practices.
				live
					? db
							.select({
								userId: environment.userId,
								state: environment.state,
								at: environment.lastActivityAt
							})
							.from(environment)
							.where(
								and(
									inArray(environment.userId, ids),
									inArray(environment.state, [...ACTIVE])
								)
							)
					: [],
				live
					? db
							.select({ userId: checkRun.userId, at: max(checkRun.createdAt) })
							.from(checkRun)
							.where(
								and(
									inArray(checkRun.userId, ids),
									// Only this workshop's work: practice elsewhere is not the trainer's.
									inArray(checkRun.exerciseId, exIds.length ? exIds : ['']),
									gt(checkRun.createdAt, new Date(opens))
								)
							)
							.groupBy(checkRun.userId)
					: []
			])
		: [[], [], []];

	const prog = new Map(progress.map((p) => [`${p.userId} ${p.exerciseId}`, p]));
	const asked = new Set(help.map((h) => `${h.userId} ${h.exerciseId}`));
	const env = new Map(envs.map((e) => [e.userId, e]));
	const lastCheck = new Map(checks.map((c) => [c.userId, c.at]));

	const rows = members.map((m) => {
		const cells: Cell[] = exercises.map((e) => {
			const p = prog.get(`${m.id} ${e.id}`);
			const done = Boolean(p?.completedAt);
			return {
				s: asked.has(`${m.id} ${e.id}`) ? 'help' : done ? 'done' : p ? 'partial' : 'none',
				done,
				passed: p?.passed ?? 0,
				total: p?.total || e.checks.length,
				min:
					p?.completedAt && p.startedAt
						? Math.max(
								1,
								Math.round(
									(p.completedAt.getTime() - p.startedAt.getTime()) / 60000
								)
							)
						: null
			};
		});
		const e = env.get(m.id);
		const times = [e?.at, lastCheck.get(m.id)].filter((d): d is Date => d instanceof Date);
		// Leaderboard: completions from the workshop window only, so work done before it does not count.
		const solved = exercises.flatMap((x) => {
			const p = prog.get(`${m.id} ${x.id}`);
			return p?.completedAt && p.completedAt.getTime() >= opens ? [p] : [];
		});
		const mins = solved
			.map((p) =>
				Math.max(1, Math.round((p.completedAt!.getTime() - p.startedAt.getTime()) / 60000))
			)
			.sort((a, b) => a - b);
		const last = solved.find((p) => p.exerciseId === exercises.at(-1)?.id)?.completedAt;
		return {
			id: m.id,
			name: m.name,
			lab: !e
				? 'stopped'
				: e.state === 'ready'
					? 'running'
					: e.state === 'stopping'
						? 'stopping'
						: 'starting',
			last: times.length ? Math.max(...times.map((d) => d.getTime())) : null,
			done: cells.filter((c) => c.done).length,
			board: {
				xp: solved.reduce((t, p) => t + p.xp, 0),
				done: solved.length,
				clean: solved.filter((p) => !p.hints && !p.solution).length,
				// The median: one exercise left open overnight does not spoil it.
				pace: mins.length ? mins[Math.floor(mins.length / 2)] : null,
				finished: last?.getTime() ?? null
			},
			cells
		};
	});

	return {
		workshop: {
			id: w.id,
			title: w.title,
			code: w.code,
			courseId: w.courseId,
			course: courseById(w.courseId)?.title ?? w.courseId,
			seats: w.seats,
			startsAt: w.startsAt.getTime(),
			endsAt: w.endsAt.getTime(),
			endedAt: w.endedAt?.getTime() ?? null,
			broadcast: w.broadcast,
			broadcastAt: w.broadcastAt?.getTime() ?? null
		},
		exercises: exercises.map((e) => ({ id: e.id, title: e.title })),
		rows,
		help: help.map((h) => {
			const i = h.exerciseId ? exIds.indexOf(h.exerciseId) : -1;
			const cell = i >= 0 ? rows.find((r) => r.id === h.userId)?.cells[i] : undefined;
			return {
				id: h.id,
				name: h.name,
				kind: h.kind,
				message: h.message,
				since: h.at.getTime(),
				exercise: i + 1,
				title: (h.exerciseId && exerciseById(h.exerciseId)?.title) || 'No exercise',
				passed: cell?.passed ?? 0,
				total: cell?.total ?? 0
			};
		}),
		stats: {
			joined: members.length,
			seats: w.seats,
			running: rows.filter((r) => r.lab === 'running').length,
			// Completions in the workshop window, as on the leaderboard.
			done: rows.reduce((t, r) => t + r.board.done, 0),
			waiting: help.length
		}
	};
}
export type ConsoleData = Awaited<ReturnType<typeof consoleData>>;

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

const MAX_HOURS = 12;

/** The create form of /app/teach and /admin/workshops. `limit` is the most seats allowed. */
export function readWorkshopForm(f: FormData, courses: { id: string }[], limit: number) {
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
	const bad = (field: string, error: string) => ({
		error: fail(400, { ...values, field, error })
	});
	if (!title) return bad('title', 'Give the workshop a title.');
	if (!courses.some((c) => c.id === courseId)) return bad('course', 'Pick a course.');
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
	return { title, courseId, seats, startsAt, endsAt, values };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * A workshop, its instructors and its warm-VM reservation. Instructors get the
 * participants' plan in the workshop window (planFor); the role keeps them off the
 * seat count, the progress grid and the requests.
 */
export async function insertWorkshop(
	tx: Tx,
	v: {
		ownerId: string;
		organizationId: string | null;
		title: string;
		courseId: string;
		seats: number;
		startsAt: Date;
		endsAt: Date;
		instructors: string[];
	}
) {
	const [w] = await tx
		.insert(workshop)
		.values({ ...v, code: newCode(), size: 'small' })
		.returning({ id: workshop.id });
	if (v.instructors.length)
		await tx
			.insert(workshopMember)
			.values(
				v.instructors.map((userId) => ({ workshopId: w.id, userId, role: 'instructor' }))
			);
	// The orchestrator warms these VMs from 10 minutes before startsAt.
	await tx.insert(poolReservation).values({
		workshopId: w.id,
		size: 'small',
		count: v.seats,
		startsAt: v.startsAt,
		endsAt: v.endsAt
	});
	return w.id;
}

/** Runs `create` again on a join-code collision. Returns '' after five tries. */
export async function withCode(create: () => Promise<string>) {
	for (let i = 0; i < 5; i++) {
		try {
			return await create();
		} catch (e) {
			const x = e as { code?: string; cause?: { code?: string } };
			if (x?.code !== '23505' && x?.cause?.code !== '23505') throw e;
		}
	}
	return '';
}
