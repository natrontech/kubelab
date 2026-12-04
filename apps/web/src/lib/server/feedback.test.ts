import { expect, test } from 'vitest';
import { parseNote } from './feedback.ts';

test('parseNote reads frontmatter and body', () => {
	const n = parseNote(
		'a.md',
		'---\nstatus: done\ntype: bug\ncreated: 2026-12-04T10:00:00Z\npage: "/app"\npr: "https://example.test/pr/1"\n---\n\nThe button is cut off.\n'
	);
	expect(n).toMatchObject({
		status: 'done',
		type: 'bug',
		page: '/app',
		body: 'The button is cut off.'
	});
	expect(parseNote('b.md', 'no frontmatter').status).toBe('new');
});
