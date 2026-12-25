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
	| { kind: 'first' }
	| { kind: 'goal' };

/** How long an exercise started outside the current course stays on the dashboard. */
export const ALSO_DAYS = 14;

const solved = (p: Progress, id: string) => Boolean(p.get(id)?.completedAt);
const unfinished = (c: C, p: Progress) => c.exercises.some((e) => !solved(p, e.id));
const started = (p: Progress, id: string) => {
	const r = p.get(id);
	return r && !r.completedAt ? (r.startedAt ?? null) : null;
};

/**
 * In one course: the exercise left open most recently, else the first one not solved.
 * `may` is opens() from plans.ts for this course: a started exercise the plan shuts is
 * skipped, and a first unsolved one it shuts comes back `locked`, for a wall instead of a link.
 */
export function nextIn(c: C, p: Progress, may: (id: string) => boolean = () => true) {
	const open = c.exercises
		.map((e) => ({ id: e.id, at: started(p, e.id) }))
		.filter((e): e is { id: string; at: Date } => Boolean(e.at) && may(e.id))
		.sort((a, b) => b.at.getTime() - a.at.getTime())[0];
	if (open) return { ...open, locked: false };
	const id = (c.exercises.find((e) => !solved(p, e.id)) ?? c.exercises[0])?.id ?? null;
	return { id, at: null, locked: Boolean(id && !may(id)) };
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
	o: {
		open: (c: T) => boolean;
		start: string | null;
		running?: string | null;
		now?: Date;
		/** The learner's goal as course ids in order (`plan()`): it comes before the path. */
		plan?: string[];
		/** opens() from plans.ts: whether the plan opens an exercise of a course. */
		opens?: (c: T, id: string) => boolean;
	}
) {
	const may = (c: T) => (id: string) => o.opens?.(c, id) ?? true;
	const usable = courses.filter((c) => o.open(c) && unfinished(c, p));
	const courseOf = (id: string) => courses.find((c) => c.exercises.some((e) => e.id === id));
	const finished = new Set(courses.filter((c) => !unfinished(c, p)).map((c) => c.id));
	const at = (c: T, why: Why) => {
		const n = nextIn(c, p, may(c));
		if (!n.id) return null;
		const w = n.at ? ({ kind: 'started', at: n.at } as Why) : why;
		return { course: c, id: n.id, why: w, locked: n.locked };
	};

	const lastSolve = [...p.entries()]
		.filter(([, r]) => r.completedAt)
		.sort(([, a], [, b]) => b.completedAt!.getTime() - a.completedAt!.getTime())[0];
	const last = lastSolve ? courseOf(lastSolve[0]) : undefined;
	const running = o.running ? courseOf(o.running) : undefined;

	let pick: { course: T; id: string; why: Why; locked: boolean } | null = null;
	if (running && usable.includes(running) && !solved(p, o.running!) && may(running)(o.running!))
		pick = { course: running, id: o.running!, why: { kind: 'running' }, locked: false };
	const inPlan = (c: T) => !o.plan || o.plan.includes(c.id);
	if (!pick && last && usable.includes(last) && inPlan(last)) pick = at(last, { kind: 'course' });
	const planned = o.plan?.map((id) => usable.find((c) => c.id === id)).find(Boolean);
	if (!pick && planned) pick = at(planned, { kind: 'goal' });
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
				usable.includes(e.course!) &&
				may(e.course!)(e.id)
		)
		.sort((a, b) => b.at.getTime() - a.at.getTime())[0];

	return { pick, also: also ?? null };
}

/** What a learner can work toward. Exams by their track in course.yaml. */
export const GOALS = {
	ckad: { exam: 'CKAD', title: 'Prepare for the CKAD', hint: 'Build and run apps on Kubernetes' },
	cka: { exam: 'CKA', title: 'Prepare for the CKA', hint: 'Run and repair the cluster itself' },
	cks: { exam: 'CKS', title: 'Prepare for the CKS', hint: 'Harden a cluster and its workloads' },
	basics: {
		exam: null,
		title: 'Learn Linux and containers first',
		hint: 'The shell, then Podman'
	}
} as const;
export type Goal = keyof typeof GOALS;
/** "the CKA", "Linux and containers": for "your plan for …". */
export const goalName = (g: Goal) =>
	GOALS[g].exam ? `the ${GOALS[g].exam}` : 'Linux and containers';
export const isGoal = (g: unknown): g is Goal => typeof g === 'string' && Object.hasOwn(GOALS, g);

type P = { id: string; track?: string | null; after: string[] };
/**
 * The courses a goal needs, in path order: the track's courses and the tracked courses they
 * follow. Linux basics and Containers have no track: they are the basics goal and optional
 * for an exam. `step` is `steps()` from path.ts.
 */
export function plan<T extends P>(courses: T[], goal: Goal, step: Map<string, number>): T[] {
	const by = new Map(courses.map((c) => [c.id, c]));
	const need = new Set<string>();
	const add = (id: string) => {
		const c = by.get(id);
		if (!c?.track || need.has(id)) return;
		need.add(id);
		c.after.forEach(add);
	};
	if (goal === 'basics')
		courses.filter((c) => !c.track && step.has(c.id)).forEach((c) => need.add(c.id));
	else courses.filter((c) => c.track === goal).forEach((c) => add(c.id));
	return courses
		.filter((c) => need.has(c.id))
		.sort((a, b) => (step.get(a.id) ?? 99) - (step.get(b.id) ?? 99));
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
