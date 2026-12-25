// Checks, XP, streaks, badges and certificates.
import { and, count, desc, eq, isNotNull, isNull, lte, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import {
	badge,
	certificate,
	checkRun,
	event,
	exerciseProgress,
	user,
	xpEvent,
	userPref
} from '#lib/server/db/schema.ts';
import { allCourses, courseById, exerciseById, mayOpen, md } from '#lib/server/catalog.ts';
import { explanation, renderExercise, type Exercise } from '#lib/server/content.ts';
import { checkScript, checkSpec, parseCheckOutput, startScript } from '#lib/server/task.ts';
import { activeEnv, exec, LabError, planFor } from '#lib/server/lab.ts';
import { track } from '#lib/server/events.ts';
import { narrowFor } from '#lib/server/marketing.ts';
import type { ExerciseStats } from '#lib/exercise-stats.ts';
import { level, milestones, opens } from '#lib/plans.ts';
import { daysIn, earnedXp, streakFromDays } from '#lib/streak-xp.ts';

export { earnedXp, streakFromDays };

export type CheckResult = { id: string; title: string; passed: boolean; output: string };

// Only the IANA names Settings, Profile offers. Intl also takes aliases and offsets such as
// `AET` or `+05:00`, which Postgres rejects or reads with the opposite sign (mail-jobs.ts).
const zones = new Set(Intl.supportedValuesOf('timeZone'));
export const validZone = (tz: string) => tz === 'UTC' || zones.has(tz);

/** Today's date (YYYY-MM-DD) in a time zone. */
const todayIn = (tz: string) =>
	new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());

export async function stats(userId: string) {
	// Streak days end at midnight in the learner's time zone (Settings, Profile).
	const [pref] = await db
		.select({ tz: userPref.timezone })
		.from(userPref)
		.where(eq(userPref.userId, userId));
	const tz = pref && validZone(pref.tz) ? pref.tz : 'UTC';
	const [{ xp }] = await db
		.select({ xp: sql<number>`coalesce(sum(${xpEvent.amount}), 0)::int` })
		.from(xpEvent)
		.where(eq(xpEvent.userId, userId));
	// Days in Node, not in Postgres: the production image lacks legacy zone names that
	// browsers report and Node accepts, such as Asia/Calcutta, and the query failed.
	const recent = await db
		.select({ at: xpEvent.createdAt })
		.from(xpEvent)
		.where(
			and(eq(xpEvent.userId, userId), sql`${xpEvent.createdAt} > now() - interval '400 days'`)
		);
	const days = daysIn(
		recent.map((r) => r.at),
		tz
	);
	const done = await db
		.select({
			id: exerciseProgress.exerciseId,
			completedAt: exerciseProgress.completedAt,
			startedAt: exerciseProgress.startedAt,
			checksPassed: exerciseProgress.checksPassed,
			checksTotal: exerciseProgress.checksTotal
		})
		.from(exerciseProgress)
		.where(eq(exerciseProgress.userId, userId));
	const badges = await db.select().from(badge).where(eq(badge.userId, userId));
	const today = todayIn(tz);
	return {
		xp,
		level: level(xp),
		streak: streakFromDays(days, new Date(`${today}T00:00:00Z`)),
		// Whether today already counts for the streak.
		today: days.includes(today),
		progress: new Map(done.map((p) => [p.id, p])),
		badges: badges.map((b) => b.badge)
	};
}

/** The exercise, if the learner may work on it: setup, checks, hints and the solution. */
async function workable(userId: string, exerciseId: string) {
	const ex = exerciseById(exerciseId);
	// The same answer for both: a workshop's private course closes when the workshop ends.
	if (!ex || !(await mayOpen(userId, ex.courseId)))
		throw new LabError(
			'This exercise is not open to you. A workshop course closes when the workshop ends.'
		);
	const { plan } = await planFor(userId);
	const course = courseById(ex.courseId);
	// Only Free while the switch is on asks when the account was made: no visitor is narrowed
	// before FREE_NARROW_FROM, so no account is either.
	const narrow =
		!plan.allCourses &&
		narrowFor(null) &&
		narrowFor(
			(
				await db.select({ createdAt: user.createdAt }).from(user).where(eq(user.id, userId))
			)[0]
		);
	if (!course || !opens(plan, course, ex.id, narrow))
		throw new LabError('This course is part of the Pro plan.');
	return ex;
}

/**
 * `fresh` runs the setup whatever the lab holds (Reset, Try again, the learner's choice to
 * set up over another exercise). `reset` marks the learner's own Reset for their stats.
 * Returns the exercise the lab holds instead, when the learner has not solved it: a setup
 * deletes the other exercises' work, so nothing ran and the learner decides.
 */
export async function startExercise(
	userId: string,
	exerciseId: string,
	fresh = false,
	reset = false
) {
	const ex = await workable(userId, exerciseId);
	const env = await activeEnv(userId);
	if (!env || env.state !== 'ready') throw new LabError('Your environment is not ready.');
	const unsolved = fresh
		? []
		: (
				await db
					.select({ id: exerciseProgress.exerciseId })
					.from(exerciseProgress)
					.where(
						and(
							eq(exerciseProgress.userId, userId),
							isNull(exerciseProgress.completedAt)
						)
					)
			)
				.map((p) => p.id)
				.filter((id) => id !== ex.id && exerciseById(id));
	const { setup } = renderExercise(ex, userId);
	const r = await exec(env.id, startScript(ex.id, setup, fresh, unsolved), 180, 'setup');
	// Output of the learner's VM: only an id the script was given counts.
	const held = r.exit_code === 0 && unsolved.find((id) => id === r.stdout.trim());
	if (held) return { id: held, title: exerciseById(held)!.title };
	await db
		.insert(exerciseProgress)
		.values({ userId, exerciseId, checksTotal: ex.checks.length })
		.onConflictDoNothing();
	if (r.exit_code !== 0)
		throw new LabError(
			'The exercise could not be prepared. Reset your environment and try again.'
		);
	await track(
		'exercise_start',
		userId,
		reset ? { exercise: exerciseId, reset } : { exercise: exerciseId }
	);
	return null;
}

/** Runs an exercise's checks with one `lab check` call. Exams use it too; the seed picks the params. */
export async function execChecks(
	envId: string,
	ex: Exercise,
	seed: string
): Promise<CheckResult[]> {
	if (!ex.task) return [];
	const r = renderExercise(ex, seed);
	const out = await exec(envId, checkScript(checkSpec(ex.task, r.params)), 60, 'check');
	const res = parseCheckOutput(ex.task, out.stdout);
	// A timeout or a broken `lab check` is no wrong answer: say so, and store nothing.
	if (!res) {
		console.error(
			'lab check failed',
			envId,
			out.exit_code,
			JSON.stringify(out.stderr.slice(-300))
		);
		throw new LabError(
			'The checks could not run in your lab. Try again. If it fails again, reset the lab.'
		);
	}
	return res.map((x, i) => ({
		id: x.id,
		title: r.checks[i].title,
		passed: x.passed,
		output: x.message ?? ''
	}));
}

export async function runChecks(userId: string, exerciseId: string) {
	const ex = await workable(userId, exerciseId);
	const env = await activeEnv(userId);
	if (!env || env.state !== 'ready') throw new LabError('Your environment is not ready.');
	const results = await execChecks(env.id, ex, userId);
	const passed = results.filter((r) => r.passed).length;
	await db
		.insert(checkRun)
		.values({ userId, envId: env.id, exerciseId, passed, total: results.length, results });
	await db
		.insert(exerciseProgress)
		.values({ userId, exerciseId, checksTotal: results.length, checksPassed: passed })
		.onConflictDoUpdate({
			target: [exerciseProgress.userId, exerciseProgress.exerciseId],
			set: {
				checksTotal: results.length,
				checksPassed: sql`greatest(${exerciseProgress.checksPassed}, ${passed})`
			}
		});

	const solved = results.length > 0 && passed === results.length;
	let award: {
		xp: number;
		badges: string[];
		certificate?: string;
		totalXp: number;
		streak: number;
		stats: ExerciseStats | null;
	} | null = null;
	if (solved) {
		const done = await complete(userId, exerciseId, ex.xp);
		if (done) {
			const s = await stats(userId);
			award = {
				...done,
				totalXp: s.xp,
				streak: s.streak,
				stats: await exerciseStats(userId, exerciseId)
			};
		}
	}
	await track('check_run', userId, { exercise: exerciseId, passed, total: results.length });
	// "Why it worked": the solution's explanation, free once the checks pass.
	const why = solved ? md(explanation(renderExercise(ex, userId).solution)) : '';
	return { results, passed, total: results.length, award, why };
}

/**
 * The learner's own record on a solved exercise: check runs up to the solve, hints,
 * the solution, Resets (tracked since 26.12.2). Null while unsolved.
 */
export async function exerciseStats(
	userId: string,
	exerciseId: string
): Promise<ExerciseStats | null> {
	const [p] = await db
		.select()
		.from(exerciseProgress)
		.where(
			and(eq(exerciseProgress.userId, userId), eq(exerciseProgress.exerciseId, exerciseId))
		);
	if (!p?.completedAt) return null;
	const [[c], [e]] = await Promise.all([
		db
			.select({
				runs: count(),
				failed: sql<number>`count(*) filter (where ${checkRun.passed} < ${checkRun.total})::int`
			})
			.from(checkRun)
			.where(
				and(
					eq(checkRun.userId, userId),
					eq(checkRun.exerciseId, exerciseId),
					lte(checkRun.createdAt, p.completedAt)
				)
			),
		db
			.select({ n: count() })
			.from(event)
			.where(
				and(
					eq(event.userId, userId),
					eq(event.name, 'exercise_start'),
					sql`${event.props}->>'exercise' = ${exerciseId}`,
					sql`${event.props}->>'reset' = 'true'`,
					lte(event.createdAt, p.completedAt)
				)
			)
	]);
	const minutes = Math.round((p.completedAt.getTime() - p.startedAt.getTime()) / 60_000);
	return {
		// ponytail: wall time, not lab time; past 3 h it likely spans a break, so it is left out.
		minutes: minutes <= 180 ? minutes : null,
		checks: c.runs,
		failed: c.failed,
		hints: p.hintsUsed,
		solution: p.solutionViewed,
		resets: e.n
	};
}

/** First completion only: XP, badges, certificate. Idempotent. */
async function complete(userId: string, exerciseId: string, baseXp: number) {
	return db.transaction(async (tx) => {
		const [p] = await tx
			.update(exerciseProgress)
			.set({ completedAt: new Date() })
			.where(
				and(
					eq(exerciseProgress.userId, userId),
					eq(exerciseProgress.exerciseId, exerciseId),
					sql`${exerciseProgress.completedAt} IS NULL`
				)
			)
			.returning();
		if (!p) return null;
		const xp = earnedXp(baseXp, p.hintsUsed, p.solutionViewed);
		await tx
			.update(exerciseProgress)
			.set({ xp })
			.where(
				and(
					eq(exerciseProgress.userId, userId),
					eq(exerciseProgress.exerciseId, exerciseId)
				)
			);
		if (xp > 0)
			await tx
				.insert(xpEvent)
				.values({ userId, amount: xp, reason: 'exercise', ref: exerciseId });

		const done = await tx
			.select({ id: exerciseProgress.exerciseId })
			.from(exerciseProgress)
			.where(
				and(
					eq(exerciseProgress.userId, userId),
					sql`${exerciseProgress.completedAt} IS NOT NULL`
				)
			);
		const doneIds = new Set(done.map((d) => d.id));
		const want: string[] = [];
		for (const [n, b] of milestones) if (doneIds.size >= n) want.push(b);
		for (const c of finished(doneIds)) want.push(`course:${c.id}`);
		const cert = (await issueCertificates(tx, userId, doneIds)).at(-1)?.id;
		const added = await tx
			.insert(badge)
			.values(want.map((b) => ({ userId, badge: b })))
			.onConflictDoNothing()
			.returning();
		await track('exercise_complete', userId, { exercise: exerciseId, xp });
		return { xp, badges: added.map((b) => b.badge), certificate: cert };
	});
}

const finished = (doneIds: Set<string>) =>
	allCourses().filter((c) => c.exercises.length && c.exercises.every((e) => doneIds.has(e.id)));

/** A certificate for each finished course that has one, if the plan includes them. One per user and course. */
async function issueCertificates(
	q: Pick<typeof db, 'select' | 'insert' | 'execute'>,
	userId: string,
	doneIds: Set<string>
) {
	const courses = finished(doneIds).filter((c) => c.certificate);
	if (!courses.length) return [];
	await lockCertificates(q, userId);
	const { plan, purchase } = await planFor(userId, q);
	if (!plan.certificates) return [];
	const [u] = await q.select({ name: user.name }).from(user).where(eq(user.id, userId));
	return q
		.insert(certificate)
		.values(
			courses.map((c) => ({
				userId,
				courseId: c.id,
				name: u?.name ?? '',
				purchase,
				exercises: c.exercises.length
			}))
		)
		.onConflictDoNothing()
		.returning({ id: certificate.id });
}

/**
 * Certificates the last check could not issue: the course was finished on a plan without
 * them (Free) and the learner upgraded later. The dashboard and the course page call this,
 * so the certificate is there on the first visit after the upgrade.
 */
export async function issueMissingCertificates(
	userId: string,
	q?: Pick<typeof db, 'select' | 'insert' | 'execute'>
): Promise<{ id: string }[]> {
	// The lock in issueCertificates holds only inside a transaction.
	if (!q) return db.transaction((tx) => issueMissingCertificates(userId, tx));
	const [done, have] = await Promise.all([
		q
			.select({ id: exerciseProgress.exerciseId })
			.from(exerciseProgress)
			.where(
				and(eq(exerciseProgress.userId, userId), isNotNull(exerciseProgress.completedAt))
			),
		q
			.select({ courseId: certificate.courseId })
			.from(certificate)
			.where(eq(certificate.userId, userId))
	]);
	const doneIds = new Set(done.map((d) => d.id));
	const held = new Set(have.map((h) => h.courseId));
	// ponytail: two indexed reads per load; the plan lookup runs only when a certificate is owed.
	if (finished(doneIds).every((c) => !c.certificate || held.has(c.id))) return [];
	return issueCertificates(q, userId, doneIds);
}

export async function useHint(userId: string, exerciseId: string, index: number) {
	const ex = await workable(userId, exerciseId);
	if (index < 0 || index >= ex.hints.length) throw new LabError('Unknown hint.');
	await db
		.insert(exerciseProgress)
		.values({ userId, exerciseId, checksTotal: ex.checks.length, hintsUsed: index + 1 })
		.onConflictDoUpdate({
			target: [exerciseProgress.userId, exerciseProgress.exerciseId],
			set: { hintsUsed: sql`greatest(${exerciseProgress.hintsUsed}, ${index + 1})` }
		});
	await track('hint_open', userId, { exercise: exerciseId, hint: index });
	return renderExercise(ex, userId).hints[index];
}

export async function viewSolution(userId: string, exerciseId: string) {
	const ex = await workable(userId, exerciseId);
	await db
		.insert(exerciseProgress)
		.values({ userId, exerciseId, checksTotal: ex.checks.length, solutionViewed: true })
		.onConflictDoUpdate({
			target: [exerciseProgress.userId, exerciseProgress.exerciseId],
			set: { solutionViewed: true }
		});
	await track('solution_view', userId, { exercise: exerciseId });
	return renderExercise(ex, userId).solution;
}

export async function recentActivity(userId: string, limit = 5) {
	return db
		.select({
			exerciseId: exerciseProgress.exerciseId,
			completedAt: exerciseProgress.completedAt,
			startedAt: exerciseProgress.startedAt
		})
		.from(exerciseProgress)
		.where(eq(exerciseProgress.userId, userId))
		.orderBy(desc(exerciseProgress.startedAt))
		.limit(limit);
}

/**
 * Takes back the certificates a withdrawn or refunded purchase issued. Issuing costs no lab
 * time, so a refund would leave them nearly free. A plan that still runs issues them again
 * (with a new id); certificates from other plans stay.
 */
export async function takeBackCertificates(
	userId: string,
	purchase: string,
	q: Pick<typeof db, 'select' | 'insert' | 'delete' | 'execute'>
) {
	await lockCertificates(q, userId);
	const gone = await q
		.delete(certificate)
		.where(and(eq(certificate.userId, userId), eq(certificate.purchase, purchase)))
		.returning({ id: certificate.id });
	if (gone.length) await issueMissingCertificates(userId, q);
}

/**
 * Serialises issuing and taking back per learner until the transaction ends. Without it,
 * withdrawing Pro and a pass at once could each reissue under the other and keep both.
 */
const lockCertificates = (q: Pick<typeof db, 'execute'>, userId: string) =>
	q.execute(sql`select pg_advisory_xact_lock(hashtext(${'certificates:' + userId}))`);
