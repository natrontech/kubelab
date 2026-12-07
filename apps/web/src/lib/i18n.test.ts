import { readFileSync, readdirSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { getLocale, overwriteGetLocale } from '#lib/paraglide/runtime.js';
import { germanRoute, href, versions } from './i18n.ts';

const keys = (locale: string) =>
	Object.keys(JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))).sort();

test('every English message has a German one, and no German one is left over', () => {
	expect(keys('de')).toEqual(keys('en'));
});

test('no message key appears twice: JSON.parse would keep only the last', () => {
	for (const locale of ['en', 'de']) {
		const raw = [
			...readFileSync(`messages/${locale}.json`, 'utf8').matchAll(/^\t"([^"]+)":/gm)
		];
		expect(raw.length, locale).toBe(keys(locale).length);
	}
});

test('only pages with a German version exist under /de', () => {
	expect(germanRoute('/de/courses')).toBe('/courses');
	expect(germanRoute('/de')).toBe('/');
	expect(germanRoute('/de/')).toBe('/');
	expect(germanRoute('/de/pricing/')).toBe('/pricing');
	expect(germanRoute('/de/courses/linux-basics')).toBe('/courses/linux-basics');
	expect(germanRoute('/de/login')).toBe('/login');
	expect(germanRoute('/de/check-email')).toBe('/check-email');
	for (const p of [
		'/courses',
		'/de/api/progress',
		'/de/admin',
		'/de/app',
		'/dex/courses',
		'/de/help',
		'/de/courses/linux-basics/shell/ls',
		'/de/login/x',
		'/de/signupx'
	])
		expect(germanRoute(p)).toBeUndefined();
});

test('a page knows its URL in each language', () => {
	expect(versions('/')).toEqual({ en: '/', de: '/de' });
	expect(versions('/de')).toEqual({ en: '/', de: '/de' });
	expect(versions('/de/courses')).toEqual({ en: '/courses', de: '/de/courses' });
	expect(versions('/pricing')).toEqual({ en: '/pricing', de: '/de/pricing' });
	expect(versions('/help')).toEqual({ en: '/help', de: undefined });
	expect(versions('/de/signup')).toEqual({ en: '/signup', de: '/de/signup' });
	expect(versions('/legal/privacy')).toEqual({ en: '/legal/privacy', de: '/de/legal/privacy' });
	expect(versions('/legal/nope')).toEqual({ en: '/legal/nope', de: undefined });
});

test('a German link keeps its query and hash, and stays English without a German page', () => {
	const before = getLocale;
	overwriteGetLocale(() => 'de');
	try {
		expect(href('/signup?plan=team')).toBe('/de/signup?plan=team');
		expect(href('/login#top')).toBe('/de/login#top');
		expect(href('/')).toBe('/de');
		expect(href('/app?x=1')).toBe('/app?x=1');
		expect(href('/help/account')).toBe('/help/account');
		expect(href('/legal/terms')).toBe('/de/legal/terms');
	} finally {
		overwriteGetLocale(before);
	}
	expect(href('/signup?plan=team')).toBe('/signup?plan=team');
});

test('no message or legal text names Germany as a location: we say EU (Jan, 2026-12-06)', () => {
	const files = [
		'messages/en.json',
		'messages/de.json',
		...readdirSync('src/lib/legal', { recursive: true, encoding: 'utf8' })
			.filter((f) => f.endsWith('.md'))
			.map((f) => `src/lib/legal/${f}`)
	];
	for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/germany|deutschland/i);
});

test('English copy spells canceled the US way, as the rest of the app does', () => {
	const us = /\b[Cc]ancell(ed|ing)\b/;
	const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(
		(f) => /\.(svelte|md|ts)$/.test(f) && !/\.test\.ts$|(^|\/)(de|paraglide)\//.test(f)
	);
	expect(files.length).toBeGreaterThan(100);
	for (const f of files) expect(readFileSync(`src/${f}`, 'utf8'), f).not.toMatch(us);
	const en = Object.values(JSON.parse(readFileSync('messages/en.json', 'utf8'))).join('\n');
	expect(en).not.toMatch(us);
});

test('no em dash anywhere, and Swiss German writes ss, never the sharp s', () => {
	const walk = (dir: string) =>
		readdirSync(dir, { recursive: true, encoding: 'utf8' })
			.filter(
				(f) => /\.(svelte|md|ts|json|ya?ml|sh)$/.test(f) && !/(^|\/)paraglide\//.test(f)
			)
			.map((f) => `${dir}/${f}`)
			.filter((f) => statSync(f).isFile());
	const files = [...walk('src'), ...walk('messages'), ...walk('../../content')];
	expect(files.length).toBeGreaterThan(500);
	for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/[\u2014\u00df]/);
});
