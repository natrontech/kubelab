import { expect, test } from 'vitest';
import { md } from './markdown.ts';

test('a link to another site opens in a new tab and says so', () => {
	expect(md('Read more in [Pods](https://kubernetes.io/docs/concepts/workloads/pods/).')).toBe(
		'<p>Read more in <a href="https://kubernetes.io/docs/concepts/workloads/pods/" target="_blank" rel="noopener">Pods<span class="sr-only"> (opens in a new tab)</span></a>.</p>\n'
	);
});

test('a link inside the app stays in the same tab', () => {
	expect(md('See [the help](/help/labs).')).toBe(
		'<p>See <a href="/help/labs">the help</a>.</p>\n'
	);
});
