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
