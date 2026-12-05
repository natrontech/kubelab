// Checks, XP, streaks, badges and certificates.
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import {
	badge,
	certificate,
	checkRun,
	exerciseProgress,
	user,
	xpEvent
} from '#lib/server/db/schema.ts';
import { allCourses, courseById, exerciseById, mayOpen } from '#lib/server/catalog.ts';
import { renderExercise, type Exercise } from '#lib/server/content.ts';
import { checkScript, checkSpec, clean, parseCheckOutput } from '#lib/server/task.ts';
import { activeEnv, exec, LabError, planFor } from '#lib/server/lab.ts';
import { track } from '#lib/server/events.ts';
import { level } from '#lib/plans.ts';
import { earnedXp, streakFromDays } from '#lib/server/streak-xp.ts';

export { earnedXp, streakFromDays };

export type CheckResult = { id: string; title: string; passed: boolean; output: string };

export async function stats(userId: string) {
	const [{ xp }] = await db
		.select({ xp: sql<number>`coalesce(sum(${xpEvent.amount}), 0)::int` })
		.from(xpEvent)
		.where(eq(xpEvent.userId, userId));
	const days = await db
		.selectDistinct({
			d: sql<string>`to_char(${xpEvent.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`
		})
		.from(xpEvent)
		.where(
			and(eq(xpEvent.userId, userId), sql`${xpEvent.createdAt} > now() - interval '400 days'`)
		);
	const done = await db
		.select({
			id: exerciseProgress.exerciseId,
			completedAt: exerciseProgress.completedAt,
			checksPassed: exerciseProgress.checksPassed,
			checksTotal: exerciseProgress.checksTotal
		})
		.from(exerciseProgress)
		.where(eq(exerciseProgress.userId, userId));
	const badges = await db.select().from(badge).where(eq(badge.userId, userId));
	return {
		xp,
		level: level(xp),
		streak: streakFromDays(days.map((d) => d.d)),
		progress: new Map(done.map((p) => [p.id, p])),
		badges: badges.map((b) => b.badge)
	};
}

export async function startExercise(userId: string, exerciseId: string) {
	const ex = exerciseById(exerciseId);
	if (!ex || !(await mayOpen(userId, ex.courseId))) throw new LabError('Unknown exercise.');
	const { plan } = await planFor(userId);
	if (!plan.allCourses && courseById(ex.courseId)?.level !== 'beginner')
		throw new LabError('This course is part of the Pro plan.');
	const env = await activeEnv(userId);
	if (!env || env.state !== 'ready') throw new LabError('Your environment is not ready.');
	await db
		.insert(exerciseProgress)
		.values({ userId, exerciseId, checksTotal: ex.checks.length })
		.onConflictDoNothing();
	const { setup } = renderExercise(ex, userId);
	if (setup) {
		const r = await exec(env.id, setup, 180, 'setup');
		if (r.exit_code !== 0)
			throw new LabError(
				'The exercise could not be prepared. Reset your environment and try again.'
			);
	}
	await track('exercise_start', userId, { exercise: exerciseId });
}

/**
 * Runs an exercise's checks in the environment. Exams use it too. Format v3 sends
 * one spec to `lab check`; the seed picks the learner's parameters.
 */
export async function execChecks(envId: string, ex: Exercise, seed: string) {
	const results: CheckResult[] = [];
	if (ex.task) {
		const r = renderExercise(ex, seed);
		const out = await exec(envId, checkScript(checkSpec(ex.task, r.params)), 60, 'check');
		const res = parseCheckOutput(ex.task, out.stdout, out.stderr || out.stdout);
		return res.map((x, i) => ({
			id: x.id,
			title: r.checks[i].title,
			passed: x.passed,
			output: x.message ?? ''
		}));
	}
	for (const c of ex.checks) {
		const r = await exec(envId, c.script, 30, 'check');
		results.push({
			id: c.id,
			title: c.title,
			passed: r.exit_code === 0,
			output: clean((r.stdout + r.stderr).trim().slice(-500))
		});
	}
	return results;
}

export async function runChecks(userId: string, exerciseId: string) {
	const ex = exerciseById(exerciseId);
	if (!ex || !(await mayOpen(userId, ex.courseId))) throw new LabError('Unknown exercise.');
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

	let award: {
		xp: number;
		badges: string[];
		certificate?: string;
		totalXp: number;
		streak: number;
	} | null = null;
	if (results.length && passed === results.length) {
		const done = await complete(userId, exerciseId, ex.xp);
		if (done) {
			const s = await stats(userId);
			award = { ...done, totalXp: s.xp, streak: s.streak };
		}
	}
	await track('check_run', userId, { exercise: exerciseId, passed, total: results.length });
	return { results, passed, total: results.length, award };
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
		if (doneIds.size >= 1) want.push('first-steps');
		if (doneIds.size >= 10) want.push('ten-exercises');
		if (doneIds.size >= 50) want.push('fifty-exercises');
		let cert: string | undefined;
		for (const c of allCourses()) {
			if (c.exercises.length && c.exercises.every((e) => doneIds.has(e.id))) {
				want.push(`course:${c.id}`);
				const { plan } = await planFor(userId);
				if (c.certificate && plan.certificates) {
					const [u] = await tx
						.select({ name: user.name })
						.from(user)
						.where(eq(user.id, userId));
					const [row] = await tx
						.insert(certificate)
						.values({ userId, courseId: c.id, name: u?.name ?? '' })
						.onConflictDoNothing()
						.returning();
					if (row) cert = row.id;
				}
			}
		}
		const added = await tx
			.insert(badge)
			.values(want.map((b) => ({ userId, badge: b })))
			.onConflictDoNothing()
			.returning();
		await track('exercise_complete', userId, { exercise: exerciseId, xp });
		return { xp, badges: added.map((b) => b.badge), certificate: cert };
	});
}

export async function useHint(userId: string, exerciseId: string, index: number) {
	const ex = exerciseById(exerciseId);
	if (!ex || index < 0 || index >= ex.hints.length || !(await mayOpen(userId, ex.courseId)))
		throw new LabError('Unknown hint.');
	await db
		.insert(exerciseProgress)
		.values({ userId, exerciseId, checksTotal: ex.checks.length, hintsUsed: index + 1 })
		.onConflictDoUpdate({
			target: [exerciseProgress.userId, exerciseProgress.exerciseId],
			set: { hintsUsed: sql`greatest(${exerciseProgress.hintsUsed}, ${index + 1})` }
		});
	return renderExercise(ex, userId).hints[index];
}

export async function viewSolution(userId: string, exerciseId: string) {
	const ex = exerciseById(exerciseId);
	if (!ex || !(await mayOpen(userId, ex.courseId))) throw new LabError('Unknown exercise.');
	await db
		.insert(exerciseProgress)
		.values({ userId, exerciseId, checksTotal: ex.checks.length, solutionViewed: true })
		.onConflictDoUpdate({
			target: [exerciseProgress.userId, exerciseProgress.exerciseId],
			set: { solutionViewed: true }
		});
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
