// Languages, ADR 0013: English at /, German under /de.
import { getLocale } from '#lib/paraglide/runtime.js';

// Pages with a German version. Anything else under /de is not found, so the prefix can never
// route around the path checks in hooks.server.ts (API origin check, admin and impersonation guards).
const GERMAN = [
	/^\/$/,
	/^\/courses$/,
	/^\/courses\/[^/]+$/,
	/^\/pricing$/,
	/^\/workshops$/,
	/^\/cancel$/,
	/^\/legal\/(terms|privacy|imprint|subprocessors)$/,
	/^\/mail\/unsubscribe$/,
	/^\/newsletter\/confirm$/,
	/^\/(login|signup|check-email|confirm-email|forgot-password|reset-password|two-factor|sign-in-link)$/
];

const hasGerman = (route: string) => GERMAN.some((r) => r.test(route));

/** The route for a German URL (/de/courses → /courses), or undefined when there is none. */
export function germanRoute(path: string) {
	const m = /^\/de(\/.*)?$/.exec(path);
	const route = m && (m[1]?.replace(/(.)\/$/, '$1') ?? '/');
	return route && hasGerman(route) ? route : undefined;
}

/** A page's English path and its German one, if it has one. */
export function versions(path: string) {
	const en = germanRoute(path) ?? path;
	return { en, de: hasGerman(en) ? (en === '/' ? '/de' : `/de${en}`) : undefined };
}

/** A link in the page's language: the German page when there is one. Keeps ?query and #hash. */
export function href(path: string) {
	const i = path.search(/[?#]/);
	const [p, rest] = i < 0 ? [path, ''] : [path.slice(0, i), path.slice(i)];
	const de = getLocale() === 'de' && versions(p).de;
	return de ? de + rest : path;
}
