// The content catalog, loaded once per process, with Markdown rendered on the
// server. Content is trusted repo content (see .claude/rules/frontend.md).
import { resolve } from 'node:path';
import { marked } from 'marked';
import { CONTENT_DIR } from '$app/env/private';
import { loadContent, renderExercise, type Course, type Exercise } from '#lib/server/content.ts';

let cache: Course[] | null = null;

export function catalog(): Course[] {
	cache ??= loadContent(resolve(CONTENT_DIR));
	return cache;
}

export const courseById = (id: string) => catalog().find((c) => c.id === id);
export const exerciseById = (id: string) =>
	catalog()
		.flatMap((c) => c.exercises)
		.find((e) => e.id === id);

export const md = (s: string) => marked.parse(s, { async: false, gfm: true }) as string;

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

type Done = Map<string, { completedAt: Date | null }>;

/** A course card: counts and the next exercise to open. */
export function summarize(c: Course, done: Done) {
	const completed = c.exercises.filter((e) => done.get(e.id)?.completedAt).length;
	const next = c.exercises.find((e) => !done.get(e.id)?.completedAt) ?? c.exercises[0];
	return {
		id: c.id,
		title: c.title,
		summary: c.summary,
		level: c.level,
		track: c.track ?? null,
		modules: c.modules.length,
		total: c.exercises.length,
		completed,
		minutes: c.minutes,
		next: next?.id ?? null
	};
}
export type CourseSummary = ReturnType<typeof summarize>;
