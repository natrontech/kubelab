import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { germanRoute } from './i18n.ts';

const keys = (locale: string) =>
	Object.keys(JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))).sort();

test('every English message has a German one, and no German one is left over', () => {
	expect(keys('de')).toEqual(keys('en'));
});

test('only pages with a German version exist under /de', () => {
	expect(germanRoute('/de/courses')).toBe('/courses');
	for (const p of ['/courses', '/de/api/progress', '/de/admin', '/de/app', '/dex/courses', '/de'])
		expect(germanRoute(p)).toBeUndefined();
});
