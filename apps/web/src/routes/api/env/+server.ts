import { LAB_GATEWAY_WS } from '$app/env/public';
import { guarded, limit, requireUser } from '#lib/server/api.ts';
import {
	activeEnv,
	lastEnv,
	minutesUsed,
	planFor,
	queuePosition,
	startEnv,
	stopEnv,
	terminalToken
} from '#lib/server/lab.ts';
import { track } from '#lib/server/events.ts';

// An impersonating admin gets no terminal: the shell outlives the socket (one dtach
// session per VM), so it would be the learner's own live shell.
async function status(userId: string, impersonated = false) {
	const [env, { plan }, used] = await Promise.all([
		activeEnv(userId),
		planFor(userId),
		minutesUsed(userId)
	]);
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
			queue
		},
		lastError: !env && last?.state === 'failed' ? last.error : null,
		terminal:
			env?.state === 'ready' && !impersonated
				? { url: `${LAB_GATEWAY_WS}/term`, token: terminalToken(env.id, userId) }
				: null,
		plan: {
			id: plan.id,
			name: plan.name,
			minutesTotal: plan.hoursPerMonth * 60,
			minutesUsed: used,
			sizes: plan.sizes
		}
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
		await startEnv(u.id, size);
		await track('env_start', u.id, { size });
		return status(u.id, Boolean(event.locals.session?.impersonatedBy));
	});

export const DELETE = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		limit(u.id, 'env-change', 10);
		await stopEnv(u.id);
		return status(u.id, Boolean(event.locals.session?.impersonatedBy));
	});
