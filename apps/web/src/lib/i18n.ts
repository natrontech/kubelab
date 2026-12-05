// Languages, ADR 0013: English at /, German under /de.

// Pages with a German version. Anything else under /de is not found, so the prefix can never
// route around the path checks in hooks.server.ts (API origin check, admin and impersonation guards).
const GERMAN = [/^\/courses$/];

/** The route for a German URL (/de/courses → /courses), or undefined when there is none. */
export function germanRoute(path: string) {
	const m = /^\/de(\/.*)?$/.exec(path);
	const route = m && (m[1] ?? '/');
	return route && GERMAN.some((r) => r.test(route)) ? route : undefined;
}
