import { expect, it } from 'vitest';
import { courseLook, hue } from './course-look.ts';

it('falls back to the neutral look for a missing or unknown icon and color', () => {
	expect(courseLook('helm', 'indigo')).toEqual({ icon: 'helm', color: 'indigo' });
	expect(courseLook(undefined, 'pink')).toEqual({ icon: 'layers', color: 'slate' });
	expect(hue('teal')).toContain('--hue: var(--color-course-teal)');
});
