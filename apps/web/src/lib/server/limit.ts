import type { RequestEvent } from '@sveltejs/kit';
import { getIP } from 'better-auth/api';
import { ipAddress } from '#lib/server/client-ip.ts';

const HOUR = 3600_000;
export const DAY = 24 * HOUR;
// ponytail: per-process limits; move to Postgres if we run more than one replica.
const hits = new Map<string, number[]>();

/** The address Traefik saw, IPv6 as its /64: the same key Better Auth's limits use. */
export const client = (e: RequestEvent) =>
	getIP(e.request.headers, { advanced: { ipAddress } } as Parameters<typeof getIP>[1]) ??
	e.getClientAddress();

/** One key per inbox: mail providers ignore case, +tags, dots in the local part and a trailing dot. */
export function inbox(email: string) {
	const at = email.lastIndexOf('@');
	const local = email.slice(0, at).toLowerCase().split('+')[0].replaceAll('.', '');
	return `${local}@${email
		.slice(at + 1)
		.toLowerCase()
		.replace(/\.+$/, '')
		.replace(/^googlemail\.com$/, 'gmail.com')}`;
}

/** Allows `max` hits per key and window. Returns the minutes to wait, or 0 (and counts the hit). */
export function wait(key: string, max: number, window = HOUR, now = Date.now()) {
	// Keys nobody used for a day go once the map is big, so rotating keys cannot fill memory.
	if (hits.size > 10_000)
		for (const [k, t] of hits) if (!t.length || now - t[t.length - 1] > DAY) hits.delete(k);
	const recent = (hits.get(key) ?? []).filter((t) => now - t < window);
	hits.set(key, recent);
	if (recent.length >= max) return Math.ceil((recent[0] + window - now) / 60_000);
	recent.push(now);
	return 0;
}

/**
 * For a count that must never refuse: counts the hit and says when to warn somebody. True
 * once per window, while more than `max` hits fall into it.
 */
export const over = (key: string, max: number, window = HOUR, now = Date.now()) =>
	wait(key, max, window, now) > 0 && wait(`${key}:alert`, 1, window, now) === 0;

/** Takes back one hit, for a try that turned out right: only failures should add up. */
export const forgive = (key: string) => void hits.get(key)?.pop();
