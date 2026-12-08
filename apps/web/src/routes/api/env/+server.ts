import { LAB_GATEWAY_WS } from '$app/env/public';
import { guarded, limit, requireUser } from '#lib/server/api.ts';
import {
	activeEnv,
	keepAlive,
	lastEnv,
	queuePosition,
	quota,
	startEnv,
	stopEnv,
	terminalToken,
	vmAnswers
} from '#lib/server/lab.ts';
import { and, count, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { event as eventTable } from '#lib/server/db/schema.ts';
import { track } from '#lib/server/events.ts';

/** Why the orchestrator stopped a lab on its own (expire): shown, not reported as a failure. */
const STOPS = ['idle', 'session limit', 'account suspended', 'vm lost', 'vm off'];

// An impersonating admin gets no terminal: the shell outlives the socket (one dtach
// session per VM), so it would be the learner's own live shell.
async function status(userId: string, impersonated = false) {
	const [env, { plan, used, total }] = await Promise.all([activeEnv(userId), quota(userId)]);
	const last = env ?? (await lastEnv(userId));
	// Waiting long means every VM is taken: tell the learner where they stand.
	const queue =
		env?.state === 'requested' && Date.now() - env.requestedAt.getTime() > 10_000
			? (await queuePosition(env.requestedAt)) + 1
			: 0;
	return {
		env: env && {
			id: env.id,
			state: env.state,
			size: env.size,
			expiresAt: env.expiresAt,
			requestedAt: env.requestedAt,
			readyAt: env.readyAt,
			idleMinutes: env.idleMinutes,
			lastActivityAt: env.lastActivityAt,
			// The restore failed: this lab started empty and its work is not saved.
			unsaved: !env.persist,
			queue,
			responding: env.state !== 'ready' || !env.vmId || (await vmAnswers(env.vmId))
		},
		// A lab that never got ready failed, whether it ended as failed or went through stopping.
		lastError:
			!env &&
			last?.error &&
			!STOPS.includes(last.error) &&
			(last.state === 'failed' || !last.readyAt)
				? last.error
				: null,
		stopReason:
			!env && last?.state === 'stopped' && STOPS.includes(last.error ?? '')
				? last.error
				: null,
		saved: !env && last ? last.persist : true,
		terminal:
			env?.state === 'ready' && !impersonated
				? { url: `${LAB_GATEWAY_WS}/term`, token: terminalToken(env.id, userId) }
				: null,
		plan: {
			id: plan.id,
			name: plan.name,
			minutesTotal: total,
			minutesUsed: used,
			sizes: plan.sizes,
			once: !!plan.once
		},
		now: Date.now()
	};
}

export const GET = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		limit(u.id, 'env-get', 120); // the boot screen polls every 1.5 s
		return status(u.id, Boolean(event.locals.session?.impersonatedBy));
	});

export const POST = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		limit(u.id, 'env-change', 10);
		const body = await event.request.json().catch(() => ({}));
		const size = ['small', 'medium', 'large'].includes(body.size) ? body.size : 'small';
		await startEnv(u.id, size, body.fresh === true);
		await track('env_start', u.id, { size });
		// ponytail: counts this user's starts on every start; an index on (user_id, name) if it gets slow.
		const [{ n }] = await db
			.select({ n: count() })
			.from(eventTable)
			.where(and(eq(eventTable.userId, u.id), eq(eventTable.name, 'env_start')));
		return {
			...(await status(u.id, Boolean(event.locals.session?.impersonatedBy))),
			first: n === 1
		};
	});

/** Keep running: counts as activity, like terminal input. The session limit still holds. */
export const PATCH = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		// Its own budget: pressing Keep running must never make Stop answer 429.
		limit(u.id, 'env-keep', 10);
		await keepAlive(u.id);
		return status(u.id, Boolean(event.locals.session?.impersonatedBy));
	});

export const DELETE = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		limit(u.id, 'env-change', 10);
		await stopEnv(u.id);
		return status(u.id, Boolean(event.locals.session?.impersonatedBy));
	});
