import { expect, test } from 'vitest';
import { explanation } from './content.ts';

test('explanation is the prose after the last code block', () => {
	const s =
		'Write it:\n\n```yaml\na: 1\n```\n\nThen apply:\n\n```bash\nkubectl apply\n```\n\nThe API server stores it.\n';
	expect(explanation(s)).toBe('The API server stores it.');
	expect(explanation('No code at all.')).toBe('No code at all.');
	expect(explanation('```bash\nls\n```')).toBe('');
});
