// Shaping for /admin/insights. The SQL is in server/insights.ts.
import { MIN_SAMPLE } from './content-status.ts';

export const RANGES = { '7d': 7, '30d': 30, '90d': 90 } as const;
export type Range = keyof typeof RANGES;

export const parseRange = (q: string | null): Range =>
	q && Object.hasOwn(RANGES, q) ? (q as Range) : '30d';

/** [from, to): whole UTC days up to now, today included. */
export function rangeWindow(range: Range, now = new Date()) {
	const from = new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - RANGES[range] + 1)
	);
	return { from, to: now };
}

export const STEPS = [
	'Signed up',
	'Verified email',
	'Started a lab',
	'Ran a check',
	'Passed a check',
	'Completed an exercise',
	'Paid'
] as const;

/** n: learners per step. m: median seconds from the step before, index 0 unused. */
export type FunnelCounts = { n: number[]; m: (number | null)[] };

const rate = (a: number, b: number) => (b ? a / b : null);

export const funnelSteps = ({ n, m }: FunnelCounts) =>
	STEPS.map((label, i) => ({
		label,
		n: n[i] ?? 0,
		ofPrev: i ? rate(n[i], n[i - 1]) : null,
		ofAll: rate(n[i], n[0]),
		median: i ? (m[i] ?? null) : null
	}));

export function duration(s: number | null) {
	if (s === null) return '–';
	if (s < 60) return 'under 1 min';
	if (s < 3600) return `${Math.round(s / 60)} min`;
	if (s < 86400) return `${Math.round(s / 360) / 10} h`;
	return `${Math.round(s / 8640) / 10} d`;
}

/** k: weeks after sign-up, n: learners of the cohort active in that week. Null k: nobody active. */
export type CohortCount = { week: string; size: number; k: number | null; n: number | null };

const WEEK = 7 * 86_400_000;

/** One row per sign-up week. A cell is the share active in week k; weeks still ahead are left out. */
export function cohortTable(counts: CohortCount[], to: Date) {
	const by = new Map<string, { size: number; n: Map<number, number> }>();
	for (const c of counts) {
		const row = by.get(c.week) ?? { size: c.size, n: new Map() };
		if (c.k !== null) row.n.set(c.k, c.n ?? 0);
		by.set(c.week, row);
	}
	const rows = [...by].map(([week, c]) => {
		const started = Math.floor((to.getTime() - Date.parse(week)) / WEEK) + 1;
		return {
			week,
			size: c.size,
			cells: Array.from({ length: started }, (_, k) => (c.n.get(k) ?? 0) / c.size)
		};
	});
	return { width: Math.max(0, ...rows.map((r) => r.cells.length)), rows };
}

/**
 * Per exercise, for learners who started it in the range. aged: started more than 7 days
 * before the range ended; stale: of those, not completed. runs: their check runs.
 */
export type ExerciseCounts = {
	exercise: string;
	started: number;
	completed: number;
	runs: number;
	aged: number;
	stale: number;
};

/** The ten exercises that lose most learners, take most check runs and are left most. */
export function stuck(rows: ExerciseCounts[]) {
	const top = (score: (r: ExerciseCounts) => number, keep: (r: ExerciseCounts) => boolean) =>
		rows
			.filter((r) => r.started >= MIN_SAMPLE && keep(r))
			.map((r) => ({ ...r, score: score(r) }))
			.sort((a, b) => b.score - a.score || b.started - a.started)
			.slice(0, 10);
	return {
		unfinished: top(
			(r) => (r.started - r.completed) / r.started,
			(r) => r.completed < r.started
		),
		runs: top(
			(r) => (r.completed ? r.runs / r.completed : Infinity),
			(r) => r.runs >= MIN_SAMPLE
		),
		abandoned: top(
			(r) => r.stale / r.aged,
			(r) => r.aged >= MIN_SAMPLE && r.stale > 0
		)
	};
}

/** Feature rows in page order. Keys are event names, except the last three, which come from tables. */
export const FEATURES = [
	['env_start', 'Labs started'],
	['exercise_start', 'Exercises started'],
	['check_run', 'Check runs'],
	['exercise_complete', 'Exercises completed'],
	['hint_open', 'Hints opened'],
	['solution_view', 'Solutions viewed'],
	['course_open', 'Course pages opened'],
	['search_open', 'Search opened'],
	['exam_start', 'Practice exams started'],
	['exam_finish', 'Practice exams ended'],
	['workshop_create', 'Workshops created'],
	['workshop_join', 'Workshop joins'],
	['help_request', 'Help requests in workshops'],
	['exam_timeout', 'Practice exams that ran out of time'],
	['certificate', 'Certificates issued'],
	['invite_signup', 'Sign-ups from an invite']
] as const;

/** _active: learners with a learning event in the range (uses unused). */
export type FeatureCount = { key: string; uses: number; learners: number };

export function featureTable(counts: FeatureCount[]) {
	const by = new Map(counts.map((c) => [c.key, c]));
	const active = by.get('_active')?.learners ?? 0;
	return {
		active,
		rows: FEATURES.map(([key, label]) => {
			const { uses = 0, learners = 0 } = by.get(key) ?? {};
			return {
				key,
				label,
				uses,
				learners,
				// Invite sign-ups count inviters, who need not be active learners.
				share: active && key !== 'invite_signup' ? Math.min(1, learners / active) : null
			};
		})
	};
}
