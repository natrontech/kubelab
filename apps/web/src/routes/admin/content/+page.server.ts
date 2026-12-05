import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { allCourses } from '#lib/server/catalog.ts';
import { contentRow, type ContentCounts } from '#lib/content-status.ts';

const RANGES = { '30d': 30, '90d': 90, all: null } as const;
type Range = keyof typeof RANGES;

// Per exercise, from our own events: learners who started and finished it, and
// how many check runs passed every check. Counts only, no learner data.
export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const q = url.searchParams.get('range') ?? '30d';
	const range: Range = q in RANGES ? (q as Range) : '30d';
	const days = RANGES[range];
	const since = days ? sql`and created_at > now() - make_interval(days => ${days})` : sql``;
	const rows = await db.execute<ContentCounts & { exercise: string }>(sql`
		select props->>'exercise' as exercise,
			count(distinct user_id) filter (where name = 'exercise_start')::int as started,
			count(distinct user_id) filter (where name = 'exercise_complete')::int as completed,
			count(*) filter (where name = 'check_run')::int as runs,
			count(*) filter (where name = 'check_run' and (props->>'total')::int > 0
				and (props->>'passed')::int = (props->>'total')::int)::int as passing
		from event
		where name in ('exercise_start', 'exercise_complete', 'check_run')
			and props->>'exercise' is not null ${since}
		group by 1`);
	const counts = new Map(rows.map((r) => [r.exercise, r]));
	const known = new Set<string>();
	const courses = allCourses().map((c) => ({
		id: c.id,
		title: c.title,
		exercises: c.exercises.map((e) => {
			known.add(e.id);
			return contentRow(e.id, e.title, counts.get(e.id));
		})
	}));
	const removed = rows
		.filter((r) => !known.has(r.exercise))
		.map((r) => contentRow(r.exercise, r.exercise, r));
	return { range, courses, removed, empty: rows.length === 0 };
};
