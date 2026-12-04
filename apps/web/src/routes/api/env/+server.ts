import { LAB_GATEWAY_WS } from '$app/env/public';
import { guarded, requireUser } from '#lib/server/api.ts';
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

async function status(userId: string) {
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
			env?.state === 'ready'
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

export const GET = (event) => guarded(() => status(requireUser(event).id));

export const POST = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		const body = await event.request.json().catch(() => ({}));
		const size = ['small', 'medium', 'large'].includes(body.size) ? body.size : 'small';
		await startEnv(u.id, size);
		await track('env_start', u.id, { size });
		return status(u.id);
	});

export const DELETE = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		await stopEnv(u.id);
		return status(u.id);
	});
