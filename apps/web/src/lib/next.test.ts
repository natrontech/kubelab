import { expect, test } from 'vitest';
import { safeNext, withNext } from './next.ts';

test('safeNext keeps local paths and rejects other sites', () => {
	expect(safeNext('/join/ABC123')).toBe('/join/ABC123');
	expect(safeNext(null)).toBe('/app');
	for (const bad of [
		'//evil.example',
		'/\\evil.example',
		'https://evil.example',
		'javascript:alert(1)',
		'/\t/evil.example',
		'/\n/evil.example',
		''
	])
		expect(safeNext(bad)).toBe('/app');
});

test('withNext leaves out the default and joins a query', () => {
	expect(withNext('/signup', '/app')).toBe('/signup');
	expect(withNext('/signup', '/join/AB-12')).toBe('/signup?next=%2Fjoin%2FAB-12');
	expect(withNext('/check-email?link=1', '/pricing?checkout=pass')).toBe(
		'/check-email?link=1&next=%2Fpricing%3Fcheckout%3Dpass'
	);
});
