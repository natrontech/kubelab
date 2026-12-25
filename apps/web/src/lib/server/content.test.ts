import { expect, test } from 'vitest';
import { explanation, lint, type Course } from './content.ts';

test('explanation is the prose after the last code block', () => {
	const s =
		'Write it:\n\n```yaml\na: 1\n```\n\nThen apply:\n\n```bash\nkubectl apply\n```\n\nThe API server stores it.\n';
	expect(explanation(s)).toBe('The API server stores it.');
	expect(explanation('No code at all.')).toBe('No code at all.');
	expect(explanation('```bash\nls\n```')).toBe('');
});

test('lint: free names 1 to the number of modules', () => {
	const course = (free: unknown) =>
		({
			id: 'c',
			title: 'C',
			after: [],
			visibility: 'public',
			free,
			modules: [{ exercises: [] }, { exercises: [] }],
			exercises: []
		}) as unknown as Course;
	const bad = (free: unknown) => lint([course(free)]).some((e) => e.includes('free'));
	expect(bad(1)).toBe(false);
	expect(bad(2)).toBe(false);
	for (const f of [0, 3, 1.5, 'two']) expect(bad(f)).toBe(true);
});
