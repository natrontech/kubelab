import { expect, test } from 'vitest';
import { loadContent } from './content.ts';
import { exams } from '#lib/exams.ts';
import { help } from './docs.ts';
import { highlights, parseHighlights, unseenCount } from './highlights.ts';

// A highlight links to a course, an exam or a help page: a renamed one must fail here,
// not in front of a learner.
test('every highlight links to a page that exists', () => {
	const courses = loadContent(process.env.CONTENT_DIR ?? '../../content');
	const pages = new Set([
		...courses.map((c) => `/app/courses/${c.id}`),
		...exams.map((e) => `/app/exams/${e.id}`),
		...help.map((d) => `/help/${d.slug}`),
		'/app',
		'/app/exams',
		'/app/settings',
		'/app/settings/account',
		'/app/settings/notifications'
	]);
	expect(highlights.length).toBeGreaterThan(0);
	for (const h of highlights) expect(pages, h.title).toContain(h.href.split('#')[0]);
});

test('a broken entry fails at start, not on the page', () => {
	expect(() => parseHighlights('- date: 8.12.2026\n  kind: course')).toThrow();
	expect(() =>
		parseHighlights(
			'- {date: 2026-12-08, kind: course, title: X, body: Y, href: "https://x.test"}'
		)
	).toThrow();
	expect(parseHighlights('')).toEqual([]);
});

test('unseen counts what is newer than seen and not older than the sign-up day', () => {
	const list = parseHighlights(`
- {date: 2026-12-01, kind: course, title: A, body: a, href: /app}
- {date: 2026-12-20, kind: exam, title: C, body: c, href: /app}
- {date: 2026-12-10, kind: feature, title: B, body: b, href: /app}`);
	expect(list.map((h) => h.title)).toEqual(['C', 'B', 'A']);
	const old = new Date('2026-11-01T12:00:00Z');
	expect(unseenCount(list, null, old)).toBe(3);
	expect(unseenCount(list, '2026-12-10', old)).toBe(1);
	expect(unseenCount(list, '2026-12-20', old)).toBe(0);
	// Joined after B shipped: only C is news.
	expect(unseenCount(list, null, new Date('2026-12-15T08:00:00Z'))).toBe(1);
	expect(unseenCount(list, '2026-12-01', new Date('2026-12-15T08:00:00Z'))).toBe(1);
	// Joined on the day B shipped: B is still news.
	expect(unseenCount(list, null, new Date('2026-12-10T23:30:00Z'))).toBe(2);
});
