import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { loadContent } from './content.ts';

// The changelog is written by hand and shown at /changelog: its course line must
// match the content, or it goes stale with every new course.
test('the changelog counts the exercises and names every course', () => {
	const courses = loadContent(process.env.CONTENT_DIR ?? '../../content');
	const exercises = courses.reduce((n, c) => n + c.exercises.length, 0);
	const line = readFileSync('../../CHANGELOG.md', 'utf8')
		.split('\n')
		.find((l) => /^- \d+ exercises in /.test(l));
	expect(line).toMatch(new RegExp(`^- ${exercises} exercises in `));
	for (const c of courses) expect(line).toContain(c.title);
});
