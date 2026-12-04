import { expect, test } from 'vitest';
import { safeNext } from './next.ts';

test('safeNext keeps local paths and rejects other sites', () => {
	expect(safeNext('/join/ABC123')).toBe('/join/ABC123');
	expect(safeNext(null)).toBe('/app');
	for (const bad of [
		'//evil.example',
		'/\\evil.example',
		'https://evil.example',
		'javascript:alert(1)',
		''
	])
		expect(safeNext(bad)).toBe('/app');
});
