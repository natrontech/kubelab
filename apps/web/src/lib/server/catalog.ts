// The content catalog, loaded once per process, with Markdown rendered on the
// server. Content is trusted repo content (see .claude/rules/frontend.md).
import { resolve } from 'node:path';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { marked } from 'marked';
import { CONTENT_DIR, CONTENT_PACKS } from '$app/env/private';
import { loadPacks, renderExercise, type Course, type Exercise } from '#lib/server/content.ts';
import { db } from '#lib/server/db/index.ts';
import { member, workshop, workshopMember } from '#lib/server/db/schema.ts';

let cache: Course[] | null = null;

/** Every course, private packs included. Check mayOpen before a learner sees one. */
export function allCourses(): Course[] {
	if (!cache) {
		const errs: string[] = [];
		cache = loadPacks(
			[CONTENT_DIR, ...(CONTENT_PACKS ?? '').split(',')]
				.filter(Boolean)
				.map((d) => resolve(d)),
			errs
		);
		for (const e of errs) console.error(`content: ${e}`);
	}
	return cache;
}

/** The public catalog: marketing pages, the sitemap, exam pools, the course list. */
export const catalog = () => allCourses().filter((c) => c.visibility === 'public');

export const courseById = (id: string) => allCourses().find((c) => c.id === id);
export const exerciseById = (id: string) =>
	allCourses()
		.flatMap((c) => c.exercises)
		.find((e) => e.id === id);

/**
 * Private courses one user may open: packs of their organizations, and the
 * course of a workshop they attend until it ends.
 */
export async function privateCourses(userId: string): Promise<Course[]> {
	const priv = allCourses().filter((c) => c.visibility !== 'public');
	if (!priv.length) return [];
	const [orgs, live] = await Promise.all([
		db.select({ id: member.organizationId }).from(member).where(eq(member.userId, userId)),
		db
			.select({ courseId: workshop.courseId })
			.from(workshopMember)
			.innerJoin(workshop, eq(workshop.id, workshopMember.workshopId))
			.where(
				and(
					eq(workshopMember.userId, userId),
					isNull(workshop.endedAt),
					sql`${workshop.startsAt} - interval '1 day' < now()`,
					gt(workshop.endsAt, new Date())
				)
			)
	]);
	const vis = new Set(orgs.map((o) => `org:${o.id}`));
	const courses = new Set(live.map((w) => w.courseId));
	return priv.filter((c) => vis.has(c.visibility) || courses.has(c.id));
}

export const openCourses = async (userId: string) => [
	...catalog(),
	...(await privateCourses(userId))
];

/** The courses that follow this one on a learning path (`after` in course.yaml). */
export const following = async (userId: string, courseId: string) =>
	(await openCourses(userId))
		.filter((c) => c.after.includes(courseId))
		.map((c) => ({ id: c.id, title: c.title, icon: c.icon, color: c.color }));

export async function mayOpen(userId: string, courseId: string) {
	const c = courseById(courseId);
	if (!c) return false;
	return c.visibility === 'public' || (await privateCourses(userId)).some((p) => p.id === c.id);
}

// A code block that scrolls sideways needs keyboard focus (WCAG 2.1.1). Inline code up to
// 24 characters gets class nowrap (layout.css): it fits a 320 px phone, and a name like
// my-blog must not break at its hyphen. Longer commands and URLs still wrap.
export const md = (s: string) =>
	(marked.parse(s, { async: false, gfm: true }) as string)
		.replaceAll('<pre>', '<pre tabindex="0">')
		.replace(/(?<!<pre[^>]*>)<code>([^<]{1,24})<\/code>/g, '<code class="nowrap">$1</code>');

/** What the browser may see of an exercise, rendered for one learner: no checks' internals, no solution. */
export function publicExercise(e: Exercise, seed: string) {
	const r = renderExercise(e, seed);
	return {
		id: e.id,
		courseId: e.courseId,
		moduleId: e.moduleId,
		title: e.title,
		difficulty: e.difficulty,
		minutes: e.minutes,
		xp: e.xp,
		html: md(r.readme),
		checks: r.checks,
		hintCount: e.hints.length
	};
}

export function neighbours(e: Exercise) {
	const list = courseById(e.courseId)?.exercises ?? [];
	const i = list.findIndex((x) => x.id === e.id);
	return {
		prev: list[i - 1]?.id ?? null,
		next: list[i + 1]?.id ?? null,
		index: i + 1,
		total: list.length
	};
}

type Done = Map<string, { completedAt: Date | null; startedAt?: Date | null }>;

/**
 * A course card: counts and the next exercise to open. Next is the exercise the learner
 * left open most recently, as on the dashboard's Continue card; else the first one not solved.
 */
export function summarize(c: Course, done: Done) {
	const completed = c.exercises.filter((e) => done.get(e.id)?.completedAt).length;
	const startedAt = (id: string) => {
		const p = done.get(id);
		return p && !p.completedAt ? (p.startedAt?.getTime() ?? 0) : 0;
	};
	const open = c.exercises
		.filter((e) => startedAt(e.id))
		.sort((a, b) => startedAt(b.id) - startedAt(a.id))[0];
	const next = open ?? c.exercises.find((e) => !done.get(e.id)?.completedAt) ?? c.exercises[0];
	return {
		id: c.id,
		title: c.title,
		summary: c.summary,
		level: c.level,
		track: c.track ?? null,
		after: c.after,
		icon: c.icon,
		color: c.color,
		modules: c.modules.length,
		total: c.exercises.length,
		completed,
		minutes: c.minutes,
		next: next?.id ?? null,
		nextTitle: next?.title ?? null
	};
}
export type CourseSummary = ReturnType<typeof summarize>;
