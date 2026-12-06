/** A same-site path to return to after auth. Rejects //host and /\host, which browsers treat as other sites. */
export const safeNext = (n: string | null | undefined, fallback = '/app') =>
	n && /^\/(?![/\\])/.test(n) ? n : fallback;

/** `path` with ?next, left out when it is the default. */
export const withNext = (path: string, next: string) =>
	next === '/app'
		? path
		: `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}`;
