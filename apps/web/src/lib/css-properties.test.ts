import { readFileSync, readdirSync } from 'node:fs';
import { expect, test } from 'vitest';

// Svelte scopes classes, not @property. A component that registers --d as a length makes
// every other --d on the page a length too, and an animation delay in it turns invalid.
test('only the component that registers a CSS property uses its name', () => {
	const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
		.filter((f) => /\.(svelte|css)$/.test(f))
		.map((f) => ({ f, css: readFileSync(`src/${f}`, 'utf8') }));
	const clashes = files
		.filter(({ f }) => f.endsWith('.svelte')) // layout.css registers for everyone
		.flatMap(({ f, css }) =>
			[...css.matchAll(/@property (--[\w-]+)/g)].flatMap(([, name]) =>
				files
					.filter((o) => o.f !== f && new RegExp(`${name}(?![\\w-])`).test(o.css))
					.map((o) => `${name} of ${f} in ${o.f}`)
			)
		);
	expect(clashes).toEqual([]);
});

// Firefox (161) reads transform-box: fill-box in a mask as a box at 0,0, so parts that scale
// land elsewhere: the flask's bubbles vanished. Draw a masked part around 0,0 instead.
test('no component uses transform-box next to an SVG mask', () => {
	const clashes = readdirSync('src', { recursive: true, encoding: 'utf8' })
		.filter((f) => f.endsWith('.svelte'))
		.filter((f) => {
			const svg = readFileSync(`src/${f}`, 'utf8');
			return /<mask\b/.test(svg) && /transform-box:\s*fill-box;/.test(svg);
		});
	expect(clashes).toEqual([]);
});
