import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { germanRoute, versions } from './i18n.ts';

const keys = (locale: string) =>
	Object.keys(JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))).sort();

test('every English message has a German one, and no German one is left over', () => {
	expect(keys('de')).toEqual(keys('en'));
});

test('only pages with a German version exist under /de', () => {
	expect(germanRoute('/de/courses')).toBe('/courses');
	expect(germanRoute('/de')).toBe('/');
	expect(germanRoute('/de/courses/linux-basics')).toBe('/courses/linux-basics');
	for (const p of [
		'/courses',
		'/de/api/progress',
		'/de/admin',
		'/de/app',
		'/dex/courses',
		'/de/help',
		'/de/courses/linux-basics/shell/ls'
	])
		expect(germanRoute(p)).toBeUndefined();
});

test('a page knows its URL in each language', () => {
	expect(versions('/')).toEqual({ en: '/', de: '/de' });
	expect(versions('/de')).toEqual({ en: '/', de: '/de' });
	expect(versions('/de/courses')).toEqual({ en: '/courses', de: '/de/courses' });
	expect(versions('/pricing')).toEqual({ en: '/pricing', de: '/de/pricing' });
	expect(versions('/help')).toEqual({ en: '/help', de: undefined });
});
