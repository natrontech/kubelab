/** A same-site path to return to after auth. Rejects //host and /\host, which browsers treat as other sites. */
export const safeNext = (n: string | null | undefined, fallback = '/app') =>
	n && /^\/(?![/\\])/.test(n) ? n : fallback;
