import { describe, expect, it } from 'vitest';
import { DAY, retention } from './retention.ts';

const now = new Date('2029-01-01T00:00:00Z');
const ago = (days: number) => new Date(now.getTime() - days * DAY);

describe('retention', () => {
	it('leaves accounts used within 700 days alone', () =>
		expect(retention(ago(699), null, now)).toBe(null));
	it('warns from day 700', () => expect(retention(ago(700), null, now)).toBe('warn'));
	it('waits 30 days after the warning', () =>
		expect(retention(ago(740), ago(29), now)).toBe(null));
	it('never deletes before 730 days idle', () =>
		expect(retention(ago(729), ago(30), now)).toBe(null));
	it('deletes after both', () => expect(retention(ago(730), ago(30), now)).toBe('delete'));
	it('warns again after the learner came back', () =>
		expect(retention(ago(700), ago(800), now)).toBe('warn'));
});
