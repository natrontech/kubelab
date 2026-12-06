// Workshop helpers shared by the server and the browser.

/** Join code alphabet without look-alikes (0/O, 1/I/L). */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** "abcd efgh", "ABCDEFGH" → "ABCD-EFGH". Partial input keeps what is there. */
export function formatCode(s: string) {
	const c = s
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, '')
		.slice(0, 8);
	return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

/** Who may run a workshop's console. The caller loads memberRole only for trainers. */
export function mayManage(
	s: { admin: boolean; orgIds: string[]; trainer: boolean },
	userId: string,
	w: { ownerId: string; organizationId: string | null },
	memberRole: string | null
) {
	// Owners are checked by the caller (owned): only while they still hold the role.
	if (s.admin) return true;
	if (w.organizationId != null && s.orgIds.includes(w.organizationId)) return true;
	return s.trainer && memberRole === 'instructor';
}

export const isCode = (s: string) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(s);

/** What a participant can send the trainer from the player. */
export const REQUEST_KINDS = ['help', 'question', 'problem'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

// The server renders Swiss time, where workshops run, not its own UTC. The browser then
// shows its own zone. ponytail: outside Swiss time, the time changes once the page hydrates.
const timeZone = typeof window === 'undefined' ? 'Europe/Zurich' : undefined;
const dayFmt = new Intl.DateTimeFormat('en-GB', {
	weekday: 'short',
	day: 'numeric',
	month: 'short',
	timeZone
});
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone });

export const day = (t: number | Date) => dayFmt.format(t);
export const time = (t: number | Date) => timeFmt.format(t);

/** "Thu 4 Dec, 09:00 to 13:00", with the end day when it differs. */
export function span(start: number | Date, end: number | Date) {
	const sameDay = day(start) === day(end);
	return `${day(start)}, ${time(start)} to ${sameDay ? '' : day(end) + ', '}${time(end)}`;
}

/** Elapsed time in short words: "12 s", "3 min", "2 h". */
export function ago(ms: number) {
	const s = Math.max(0, Math.round(ms / 1000));
	if (s < 60) return `${s} s`;
	if (s < 3600) return `${Math.floor(s / 60)} min`;
	return `${Math.floor(s / 3600)} h`;
}

/** What the leaderboard needs from a console row. */
export type Standing = {
	id: string;
	name: string;
	/** XP from exercises completed during the workshop. */
	xp: number;
	done: number;
	/** Completed without a hint or the solution. */
	clean: number;
	/** Median minutes per completed exercise. */
	pace: number | null;
	/** When the last exercise of the course was completed. */
	finished: number | null;
};

/** Everyone with a completed exercise: most XP first, then most done, then fastest. */
export const ranking = <T extends Standing>(rows: T[]) =>
	rows
		.filter((r) => r.done > 0)
		.sort(
			(a, b) => b.xp - a.xp || b.done - a.done || (a.pace ?? Infinity) - (b.pace ?? Infinity)
		);

/** The lowest score wins; nobody wins when nobody qualifies. */
const best = <T>(xs: T[], score: (x: T) => number) =>
	xs.reduce<T | undefined>((w, x) => (w === undefined || score(x) < score(w) ? x : w), undefined);

/** Awards for the end of a workshop, in the order of the ranking for ties. */
export function awards<T extends Standing>(rows: T[]) {
	const ranked = ranking(rows);
	const first = best(
		ranked.filter((r) => r.finished != null),
		(r) => r.finished!
	);
	const fast = best(
		ranked.filter((r) => r.done >= 3 && r.pace != null),
		(r) => r.pace!
	);
	const clean = best(
		ranked.filter((r) => r.clean > 0),
		(r) => -r.clean
	);
	return [
		ranked[0] && {
			key: 'top',
			title: 'Top score',
			who: ranked[0],
			detail: `${ranked[0].xp} XP`
		},
		first && {
			key: 'first',
			title: 'First to finish',
			who: first,
			detail: `Last exercise done at ${time(first.finished!)}`
		},
		fast && {
			key: 'fast',
			title: 'Fastest solver',
			who: fast,
			detail: `${fast.pace} min per exercise`
		},
		clean && {
			key: 'clean',
			title: 'No hints needed',
			who: clean,
			detail: `${clean.clean} exercises without a hint`
		}
	].filter((a) => a !== undefined);
}

/** "Grace Brewster Hopper" → "Grace H.": enough for a projector. */
export function shortName(name: string) {
	const parts = name.trim().split(/\s+/);
	return parts.length > 1 ? `${parts[0]} ${parts.at(-1)![0]}.` : parts[0];
}

/** A workshop's state in the trainer and admin lists. Ended before its start means canceled. */
export function workshopStatus(
	w: { startsAt: number; endsAt: number; endedAt: number | null },
	now = Date.now()
) {
	if (w.endedAt != null && w.endedAt < w.startsAt)
		return { label: 'Canceled', cls: 'bg-subtle text-fg-2' };
	if (w.endedAt != null || w.endsAt <= now) return { label: 'Ended', cls: 'bg-subtle text-fg-2' };
	if (w.startsAt <= now) return { label: 'Live', cls: 'bg-success-50 text-success-600' };
	return { label: 'Upcoming', cls: 'bg-accent-50 text-accent-700' };
}
