// Workshops: who may teach, join codes, seats, the instructor console and the
// player's view of the workshop a learner attends.
import { needsTwoFactorSetup } from '#lib/mfa.ts';
import { randomInt } from 'node:crypto';
import { error } from '@sveltejs/kit';
import { and, asc, count, desc, eq, gt, inArray, isNull, max, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import {
	checkRun,
	environment,
	exerciseProgress,
	helpRequest,
	member,
	subscription,
	user,
	workshop,
	workshopMember
} from '#lib/server/db/schema.ts';
import { allCourses, courseById, exerciseById } from '#lib/server/catalog.ts';
import { ACTIVE } from '#lib/server/lab.ts';
import { CODE_ALPHABET } from '#lib/workshop.ts';

type Who = { id: string; role?: string | null; twoFactorEnabled?: boolean | null };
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
		);
	// Site-admin power needs two-factor, like /admin.
	const admin = u.role === 'admin' && !needsTwoFactorSetup(u);
	const orgIds = orgs.map((o) => o.id);
	return { admin, orgIds, allowed: admin || orgIds.length > 0 };
}

export const mayTeach = async (u: Who) => (await teachScope(u)).allowed;

/** Public courses, plus the private packs of the trainer's organizations. Site admins get all. */
export const teachable = (s: { admin: boolean; orgIds: string[] }) =>
	allCourses().filter(
		(c) =>
			c.visibility === 'public' ||
			s.admin ||
			s.orgIds.some((o) => c.visibility === `org:${o}`)
	);

/** The owner, an admin of the workshop's organization, or a site admin. */
export async function canManage(u: Who, w: Pick<Workshop, 'ownerId' | 'organizationId'>) {
	if (w.ownerId === u.id) return true;
	const s = await teachScope(u);
	return s.admin || (w.organizationId != null && s.orgIds.includes(w.organizationId));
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

/** Takes a seat. The row lock makes two last-seat joins wait for each other. */
export async function takeSeat(w: Workshop, userId: string) {
	return db.transaction(async (tx) => {
		await tx.execute(sql`select 1 from ${workshop} where ${workshop.id} = ${w.id} for update`);
		const [r] = await tx
			.select({ n: count() })
			.from(workshopMember)
			.where(and(eq(workshopMember.workshopId, w.id), eq(workshopMember.role, 'learner')));
		if ((r?.n ?? 0) >= w.seats) return false;
		await tx.insert(workshopMember).values({ workshopId: w.id, userId }).onConflictDoNothing();
		return true;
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
		.orderBy(desc(workshop.startsAt))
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
				// trainer has no reason to watch when a participant practises.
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
							.where(inArray(checkRun.userId, ids))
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
			finishedLast: exercises.length ? rows.filter((r) => r.cells.at(-1)?.done).length : 0,
			waiting: help.length
		}
	};
}
export type ConsoleData = Awaited<ReturnType<typeof consoleData>>;
