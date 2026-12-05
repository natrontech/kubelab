import { error, json } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { LabError } from '#lib/server/lab.ts';

export function requireUser(event: RequestEvent) {
	const u = event.locals.user;
	if (!u) error(401, 'Sign in first.');
	if (!u.emailVerified) error(403, 'Confirm your email first.');
	if (u.banned) error(403, 'This account is suspended.');
	return u;
}

/** Turns expected lab errors into 409 with a message the UI can show. */
export async function guarded<T>(fn: () => Promise<T>) {
	try {
		return json(await fn());
	} catch (e) {
		if (e instanceof LabError) return json({ message: e.message }, { status: 409 });
		throw e;
	}
}

// ponytail: per-process like the other limiters; move to Postgres with a second replica.
const hits = new Map<string, number[]>();
/** At most `max` calls per user and action per minute, else 429. */
export function limit(userId: string, action: string, max: number, now = Date.now()) {
	if (hits.size > 50_000) hits.clear(); // bounds memory; a reset only forgives a minute
	const key = `${userId}:${action}`;
	const recent = (hits.get(key) ?? []).filter((t) => now - t < 60_000);
	if (recent.length >= max) error(429, 'Too many requests. Wait a minute, then try again.');
	recent.push(now);
	hits.set(key, recent);
}
