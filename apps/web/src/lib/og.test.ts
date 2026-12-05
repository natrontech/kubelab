import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadContent } from '#lib/server/content.ts';
import { cards, ogImage } from './og.ts';

it('every preview card has its image: run `make og` after adding a course', () => {
	const missing = Object.keys(cards(loadContent('../../content'))).filter(
		(n) => !existsSync(`static${ogImage(n)}`)
	);
	expect(missing).toEqual([]);
});
