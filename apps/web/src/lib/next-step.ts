// What the dashboard offers next, and why (docs/design/dashboard-next-step.md). One rule
// for the Continue card and the course page, so both name the same exercise.

type Ex = { id: string };
type C = { id: string; title: string; after: string[]; exercises: Ex[] };
export type Progress = Map<string, { completedAt: Date | null; startedAt?: Date | null }>;

/** Why the card shows this exercise. The dashboard words each kind. */
export type Why =
	| { kind: 'running' }
	| { kind: 'started'; at: Date }
	| { kind: 'course' }
	| { kind: 'path'; after: string }
	| { kind: 'start' }
	| { kind: 'first' };

/** How long an exercise started outside the current course stays on the dashboard. */
export const ALSO_DAYS = 14;

const solved = (p: Progress, id: string) => Boolean(p.get(id)?.completedAt);
const unfinished = (c: C, p: Progress) => c.exercises.some((e) => !solved(p, e.id));
const started = (p: Progress, id: string) => {
	const r = p.get(id);
	return r && !r.completedAt ? (r.startedAt ?? null) : null;
};

/** In one course: the exercise left open most recently, else the first one not solved. */
export function nextIn(c: C, p: Progress) {
	const open = c.exercises
		.map((e) => ({ id: e.id, at: started(p, e.id) }))
		.filter((e): e is { id: string; at: Date } => Boolean(e.at))
		.sort((a, b) => b.at.getTime() - a.at.getTime())[0];
	if (open) return open;
	const id = (c.exercises.find((e) => !solved(p, e.id)) ?? c.exercises[0])?.id ?? null;
	return { id, at: null };
}

/**
 * In this order: the exercise in a running lab; the course with the latest solve, if it is
 * unfinished; the course that follows a finished one; the start course; any open course.
 * An exercise started elsewhere never takes the card: the newest of the last ALSO_DAYS
 * comes back as `also`. `open` says whether the plan opens a course.
 */
export function pickNext<T extends C>(
	courses: T[],
	p: Progress,
	o: { open: (c: T) => boolean; start: string | null; running?: string | null; now?: Date }
) {
	const usable = courses.filter((c) => o.open(c) && unfinished(c, p));
	const courseOf = (id: string) => courses.find((c) => c.exercises.some((e) => e.id === id));
	const finished = new Set(courses.filter((c) => !unfinished(c, p)).map((c) => c.id));
	const at = (c: T, why: Why) => {
		const n = nextIn(c, p);
		if (!n.id) return null;
		return { course: c, id: n.id, why: n.at ? ({ kind: 'started', at: n.at } as Why) : why };
	};

	const lastSolve = [...p.entries()]
		.filter(([, r]) => r.completedAt)
		.sort(([, a], [, b]) => b.completedAt!.getTime() - a.completedAt!.getTime())[0];
	const last = lastSolve ? courseOf(lastSolve[0]) : undefined;
	const running = o.running ? courseOf(o.running) : undefined;

	let pick: { course: T; id: string; why: Why } | null = null;
	if (running && usable.includes(running) && !solved(p, o.running!))
		pick = { course: running, id: o.running!, why: { kind: 'running' } };
	if (!pick && last && usable.includes(last)) pick = at(last, { kind: 'course' });
	if (!pick && last && finished.has(last.id)) {
		const following =
			usable.find((c) => c.after.includes(last.id)) ??
			usable.find((c) => c.after.length && c.after.every((a) => finished.has(a)));
		if (following) pick = at(following, { kind: 'path', after: last.title });
	}
	if (!pick) {
		const c = usable.find((c) => c.id === o.start) ?? usable[0];
		if (c) pick = at(c, lastSolve ? { kind: 'first' } : { kind: 'start' });
	}

	const since = (o.now ?? new Date()).getTime() - ALSO_DAYS * 86_400_000;
	const also = [...p.entries()]
		.map(([id, r]) => ({ id, at: !r.completedAt ? r.startedAt : null, course: courseOf(id) }))
		.filter(
			(e): e is { id: string; at: Date; course: T } =>
				Boolean(e.at && e.course) &&
				e.at!.getTime() >= since &&
				e.course !== pick?.course &&
				usable.includes(e.course!)
		)
		.sort((a, b) => b.at.getTime() - a.at.getTime())[0];

	return { pick, also: also ?? null };
}

/** "Dec 6", the same on the server and in the browser. */
// ponytail: UTC, so the server render and hydration agree; the learner's zone if a date reads a day off.
export const shortDate = (iso: string) =>
	new Date(iso).toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** "today", "yesterday" or "on Dec 6", for "You started it …". */
export function onDay(iso: string, now = new Date()) {
	const days = Math.round(
		(Date.parse(now.toISOString().slice(0, 10)) - Date.parse(iso.slice(0, 10))) / 86_400_000
	);
	return days === 0 ? 'today' : days === 1 ? 'yesterday' : `on ${shortDate(iso)}`;
}
