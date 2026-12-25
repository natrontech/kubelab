// Paywall views for the Paywall block on /admin/insights (paywall() in lib/server/events.ts).

/** Where a learner meets a paywall: the `wall` of a paywall_view event. */
export const WALLS = [
	'chapter_end',
	'course_page',
	'locked_exercise',
	'hours_out',
	'certificate',
	'exam'
] as const;
export type Wall = (typeof WALLS)[number];

/**
 * Offers a learner hid for good, kept in user_pref.onboarding.dismissed (not the event table):
 * the chapter-end Week Pass offer, the Week Pass ending card, and each ended pass's card
 * (`week_ended:<pass id>`).
 */
export const dismissible = (key: unknown): key is string =>
	typeof key === 'string' &&
	(key === 'chapter_end' || key === 'week_ending' || /^week_ended:[\w-]{1,100}$/.test(key));

/** Hides an offer for good (dismissible above). Fire and forget, as seenWall. */
export function dismissWall(key: string) {
	fetch('/api/paywall', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ dismiss: key }),
		keepalive: true
	}).catch(() => {});
}

/**
 * The page shows a wall: record it. Pages call this once the wall renders, never their
 * load functions, because hovering a link preloads the next page and runs its load.
 */
export function seenWall(wall: Wall, course: string | null = null) {
	fetch('/api/paywall', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ wall, course }),
		keepalive: true
	}).catch(() => {});
}

/**
 * seenWall() as an action on the element that shows the wall, once: `use:wallSeen={['exam', null]}`.
 * null records nothing, until an update brings a wall.
 */
export function wallSeen(_: Element, at: [Wall, string | null] | null) {
	let done = false;
	const see = (a: [Wall, string | null] | null) => {
		if (!a || done) return;
		done = true;
		seenWall(...a);
	};
	see(at);
	return { update: see };
}
