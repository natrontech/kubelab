// Shaping for /admin/insights. The SQL is in server/insights.ts.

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
