import type { RequestEvent } from '@sveltejs/kit';
import { LAB_GATEWAY_WS } from '$app/env/public';
import { guarded, limit, requireUser } from '#lib/server/api.ts';
import { keepAlive, labStatus, startEnv, stopEnv, terminalToken } from '#lib/server/lab.ts';
import { and, count, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { event as eventTable } from '#lib/server/db/schema.ts';
import { track } from '#lib/server/events.ts';

// An impersonating admin gets no terminal: the shell outlives the socket (one dtach
// session per VM), so it would be the learner's own live shell.
async function status(event: RequestEvent, userId: string) {
	const s = await labStatus(userId);
	return {
		...s,
		terminal:
			s.env?.state === 'ready' && !event.locals.session?.impersonatedBy
				? { url: `${LAB_GATEWAY_WS}/term`, token: terminalToken(s.env.id, userId) }
				: null
	};
}

export const GET = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		limit(u.id, 'env-get', 120); // the boot screen polls every 1.5 s
		return status(event, u.id);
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
			...(await status(event, u.id)),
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
		return status(event, u.id);
	});

export const DELETE = (event) =>
	guarded(async () => {
		const u = requireUser(event);
		limit(u.id, 'env-change', 10);
		await stopEnv(u.id);
		return status(event, u.id);
	});
