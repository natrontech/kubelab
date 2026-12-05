import { describe, expect, it } from 'vitest';
import { breadcrumbs, firstParagraph, ldScript } from './seo.ts';

describe('ldScript', () => {
	it('cannot be closed by a string in the data', () => {
		const s = ldScript([{ name: '</script><script>alert(1)</script>' }]);
		expect(s.match(/<\/script>/g)).toHaveLength(1);
		expect(JSON.parse(s.slice(s.indexOf('>') + 1, -9))['@graph'][0].name).toContain(
			'</script>'
		);
	});
});

describe('breadcrumbs', () => {
	it('numbers items from 1 with absolute URLs', () => {
		const b = breadcrumbs('https://x.test', [
			['Courses', '/courses'],
			['Basics', '/courses/b']
		]) as { itemListElement: { position: number; item: string }[] };
		expect(b.itemListElement.map((i) => [i.position, i.item])).toEqual([
			[1, 'https://x.test/courses'],
			[2, 'https://x.test/courses/b']
		]);
	});
});

describe('firstParagraph', () => {
	it('drops Markdown and stops at the first blank line', () => {
		expect(firstParagraph('Run `nginx` in [a pod](https://k8s.io).\n\n## Requirements')).toBe(
			'Run nginx in a pod.'
		);
	});
	it('cuts long text at a word', () => {
		const s = firstParagraph('word '.repeat(60), 30);
		expect(s.length).toBeLessThanOrEqual(31);
		expect(s.endsWith('word…')).toBe(true);
	});
});
