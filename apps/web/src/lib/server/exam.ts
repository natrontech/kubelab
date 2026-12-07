// Practice exams on the server (ADR 0012). The server owns the clock: every action
// checks the deadline, and an attempt past its grace period is settled on the next read.
// Exams never touch exercise progress, so they give no XP, badges or certificates.
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { examAttempt, examTask } from '#lib/server/db/schema.ts';
import { catalog, exerciseById } from '#lib/server/catalog.ts';
import { activeEnv, exec, LabError, planFor, quota } from '#lib/server/lab.ts';
import { execChecks } from '#lib/server/progress.ts';
import { renderExercise } from '#lib/server/content.ts';
import { forgetSetUp } from '#lib/server/task.ts';
import { track } from '#lib/server/events.ts';
import {
	draw,
	examById,
	examPool,
	newSeed,
	phase,
	score,
	taskScore,
	type Phase
} from '#lib/exams.ts';

export type Attempt = typeof examAttempt.$inferSelect;
export type Task = typeof examTask.$inferSelect;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ends an attempt with the results stored so far. `finished` only comes from a running
 * attempt. `expired` may run again: a check accepted in the grace period can land after
 * a read settled the attempt, and the learner's finish then counts it.
 */
async function settle(a: Attempt, state: 'finished' | 'expired') {
	const now = new Date();
	let pct = 0;
	const row = await db.transaction(async (tx) => {
		// A check saving now waits for this lock and then sees the new state (checkTask).
		await tx.execute(
			sql`select 1 from ${examAttempt} where ${examAttempt.id} = ${a.id} for update`
		);
		const tasks = await tx
			.select({ checksPassed: examTask.checksPassed, checksTotal: examTask.checksTotal })
			.from(examTask)
			.where(eq(examTask.attemptId, a.id));
		pct = score(tasks);
		const [r] = await tx
			.update(examAttempt)
			.set({
				state,
				finishedAt: state === 'finished' ? now : a.deadlineAt,
				score: pct,
				passed: pct >= (examById(a.examId)?.passMark ?? 100)
			})
			.where(
				and(
					eq(examAttempt.id, a.id),
					state === 'finished'
						? eq(examAttempt.state, 'active')
						: inArray(examAttempt.state, ['active', 'expired'])
				)
			)
			.returning();
		return r;
	});
	if (row && a.state === 'active')
		await track('exam_finish', a.userId, { exam: a.examId, state, score: pct });
	return row ?? (await db.select().from(examAttempt).where(eq(examAttempt.id, a.id)))[0];
}

/** The attempt as it stands now: settled first if its time and grace are over. */
const fresh = (a: Attempt) => (phase(a) === 'over' ? settle(a, 'expired') : a);

async function own(userId: string, id: string) {
	if (!UUID.test(id)) return null;
	const [a] = await db
		.select()
		.from(examAttempt)
		.where(and(eq(examAttempt.id, id), eq(examAttempt.userId, userId)));
	return a ? fresh(a) : null;
}

/** The learner's running attempt, if any. */
export async function runningAttempt(userId: string) {
	const [a] = await db
		.select()
		.from(examAttempt)
		.where(and(eq(examAttempt.userId, userId), eq(examAttempt.state, 'active')));
	if (!a) return null;
	const now = await fresh(a);
	return now.state === 'active' ? now : null;
}

export async function attemptWithTasks(userId: string, id: string) {
	const a = await own(userId, id);
	if (!a) return null;
	const tasks = await db
		.select()
		.from(examTask)
		.where(eq(examTask.attemptId, a.id))
		.orderBy(examTask.position);
	return { attempt: a, tasks };
}

export async function listAttempts(userId: string) {
	await runningAttempt(userId); // settles one whose time ran out
	return db
		.select()
		.from(examAttempt)
		.where(eq(examAttempt.userId, userId))
		.orderBy(desc(examAttempt.startedAt))
		.limit(50);
}

export async function startExam(userId: string, examId: string) {
	const def = examById(examId);
	if (!def) throw new LabError('This exam does not exist.');
	const { plan } = await planFor(userId);
	if (!plan.exams) throw new LabError('Practice exams are part of Pro and Exam Pass.');
	const open = await runningAttempt(userId);
	if (open) return { id: open.id, examId: open.examId };

	const startedAt = new Date();
	const deadlineAt = new Date(startedAt.getTime() + def.minutes * 60_000);
	// The lab must outlast the exam. A lab that boots later gets a full session anyway.
	const env = await activeEnv(userId);
	if (env && env.state !== 'stopping' && env.expiresAt < deadlineAt) {
		const left = Math.max(0, Math.floor((env.expiresAt.getTime() - Date.now()) / 60_000));
		throw new LabError(
			`Your lab session ends in ${left} min and the exam takes ${def.minutes} min. Stop the lab, then start the exam again.`
		);
	}
	if (!env) {
		const q = await quota(userId);
		const left = q.total - q.used;
		if (left < def.minutes)
			throw new LabError(
				`The exam takes ${def.minutes} min of lab time. You have ${Math.max(0, left)} min left.`
			);
	}

	const seed = newSeed();
	const ids = draw(examPool(def, catalog()), def.tasks, seed);
	try {
		const id = await db.transaction(async (tx) => {
			const [a] = await tx
				.insert(examAttempt)
				.values({ userId, examId, seed, startedAt, deadlineAt })
				.returning({ id: examAttempt.id });
			await tx.insert(examTask).values(
				ids.map((exerciseId, i) => ({
					attemptId: a.id,
					position: i + 1,
					exerciseId,
					checksTotal: exerciseById(exerciseId)?.checks.length ?? 0
				}))
			);
			return a.id;
		});
		await track('exam_start', userId, { exam: examId });
		return { id, examId };
	} catch (e) {
		// The partial unique index: a second request started an exam first.
		const won = await runningAttempt(userId);
		if (won) return { id: won.id, examId: won.examId };
		throw e;
	}
}

async function taskIn(userId: string, attemptId: string, position: number, during: Phase[]) {
	const a = await own(userId, attemptId);
	if (!a) throw new LabError('This exam does not exist.');
	if (!during.includes(phase(a)))
		throw new LabError(a.state === 'active' ? 'The time is up.' : 'This exam has ended.');
	const [t] = await db
		.select()
		.from(examTask)
		.where(and(eq(examTask.attemptId, a.id), eq(examTask.position, position)));
	if (!t) throw new LabError('This task does not exist.');
	return t;
}

const where = (t: Task) =>
	and(eq(examTask.attemptId, t.attemptId), eq(examTask.position, t.position));

async function readyEnv(userId: string) {
	const env = await activeEnv(userId);
	if (!env || env.state !== 'ready')
		throw new LabError('Your lab is not running. Start it, then try again.');
	return env;
}

export async function flagTask(userId: string, attemptId: string, position: number, on: boolean) {
	const t = await taskIn(userId, attemptId, position, ['running']);
	await db.update(examTask).set({ flagged: on }).where(where(t));
}

/** Setups running right now, by attempt and position. A second call waits for the same run. */
// ponytail: in-process like limit(), one web replica; a database lock if the app scales out.
const preparing = new Map<string, Promise<void>>();

/**
 * Runs the task's setup once. Checks only count for tasks the server set up. `again` runs
 * it once more, for a lab that lost it: a VM that died before its archive, a failed restore.
 */
export async function prepareTask(
	userId: string,
	attemptId: string,
	position: number,
	again = false
) {
	const t = await taskIn(userId, attemptId, position, ['running']);
	if (t.preparedAt && !again) return;
	const ex = exerciseById(t.exerciseId);
	if (!ex) throw new LabError('This task is no longer available.');
	const env = await readyEnv(userId);
	const key = `${t.attemptId}:${position}`;
	let run = preparing.get(key);
	if (!run) {
		run = (async () => {
			// Another call may have finished while this one waited for the lab.
			if (!again && (await taskIn(userId, attemptId, position, ['running'])).preparedAt)
				return;
			// The attempt is the seed: a fresh exam gets fresh names and values.
			const { setup } = renderExercise(ex, t.attemptId);
			if (setup) {
				// The task may reuse an exercise's namespaces: that exercise needs its setup again.
				const r = await exec(env.id, forgetSetUp + setup, 180, 'setup');
				if (r.exit_code !== 0)
					throw new LabError('This task could not be prepared. Try again.');
			}
			// Written only after the setup succeeded: a restart in the middle sets it up again.
			await db.update(examTask).set({ preparedAt: new Date() }).where(where(t));
		})().finally(() => preparing.delete(key));
		preparing.set(key, run);
	}
	return run;
}

/** Runs the task's checks and stores the result. The learner sees it after the exam. */
export async function checkTask(userId: string, attemptId: string, position: number) {
	const t = await taskIn(userId, attemptId, position, ['running', 'grace']);
	const ex = exerciseById(t.exerciseId);
	if (!t.preparedAt || !ex) return; // never set up: the task scores 0
	const env = await readyEnv(userId);
	const results = await execChecks(env.id, ex, t.attemptId);
	// The checks take up to a minute: a finish from another tab may have scored meanwhile.
	// A finished attempt keeps its score; an expired one is scored again with this task.
	const saved = await db
		.update(examTask)
		.set({
			results,
			...taskScore(results, ex.task?.checks.filter((c) => c.guard).map((c) => c.id) ?? []),
			checkedAt: new Date()
		})
		.where(
			and(
				where(t),
				sql`exists (select 1 from ${examAttempt} where ${examAttempt.id} = ${t.attemptId}
					and ${examAttempt.state} <> 'finished' for share)`
			)
		)
		.returning({ position: examTask.position });
	if (!saved.length) return;
	const a = await own(userId, attemptId);
	if (a?.state === 'expired') await settle(a, 'expired');
}

/** Ends the attempt now. In time it counts as finished; after the deadline as expired. */
export async function finishExam(userId: string, attemptId: string) {
	const a = await own(userId, attemptId);
	if (!a) throw new LabError('This exam does not exist.');
	if (a.state === 'finished') return a;
	return settle(a, phase(a) === 'running' ? 'finished' : 'expired');
}
