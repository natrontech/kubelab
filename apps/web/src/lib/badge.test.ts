import { describe, expect, it } from 'vitest';
import { badgeSvg } from './badge.ts';

describe('badgeSvg', () => {
	it('says completed, with the course, and grows with the text', () => {
		const short = badgeSvg('Linux basics', false);
		const long = badgeSvg('Kubernetes advanced', false);
		expect(short).toContain('aria-label="KubeLab: Linux basics completed"');
		expect(short).not.toMatch(/verified/i);
		const w = (s: string) => Number(/width="(\d+)"/.exec(s)![1]);
		expect(w(long)).toBeGreaterThan(w(short));
	});

	it('says revoked for a revoked certificate', () => {
		const s = badgeSvg('Linux basics', true);
		expect(s).toContain('KubeLab: revoked');
		expect(s).not.toContain('Linux basics');
	});

	it('escapes markup', () => {
		expect(badgeSvg('<script>"x"', false)).not.toContain('<script>');
	});
});
