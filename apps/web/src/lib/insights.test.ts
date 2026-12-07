import { describe, expect, it } from 'vitest';
import {
	cohortTable,
	duration,
	FEATURES,
	featureTable,
	funnelSteps,
	parseRange,
	rangeWindow,
	stuck
} from './insights.ts';

describe('parseRange', () => {
	it('keeps a known range', () => expect(parseRange('90d')).toBe('90d'));
	it('falls back to 30 days', () => {
		expect(parseRange(null)).toBe('30d');
		expect(parseRange('toString')).toBe('30d');
	});
});

describe('rangeWindow', () => {
	it('starts at UTC midnight and counts today as a day', () => {
		const now = new Date('2027-03-10T15:00:00Z');
		expect(rangeWindow('7d', now)).toEqual({ from: new Date('2027-03-04T00:00:00Z'), to: now });
	});
});

describe('funnelSteps', () => {
	it('rates each step against the one before and against sign-ups', () => {
		const s = funnelSteps({ n: [10, 8, 4, 4, 2, 1, 0], m: [null, 60, 3600, null, 30, 30, 9] });
		expect(s.map((x) => x.n)).toEqual([10, 8, 4, 4, 2, 1, 0]);
		expect(s[0]).toMatchObject({ label: 'Signed up', ofPrev: null, ofAll: 1, median: null });
		expect(s[2]).toMatchObject({ ofPrev: 0.5, ofAll: 0.4, median: 3600 });
		expect(s[6]).toMatchObject({ label: 'Paid', ofPrev: 0, ofAll: 0 });
	});

	it('has no rates without sign-ups', () => {
		const s = funnelSteps({ n: [0, 0, 0, 0, 0, 0, 0], m: [] });
		expect(s.every((x) => x.ofPrev === null && x.ofAll === null)).toBe(true);
	});
});

describe('duration', () => {
	it('picks a readable unit', () => {
		expect(duration(null)).toBe('–');
		expect(duration(40)).toBe('under 1 min');
		expect(duration(12 * 60 + 20)).toBe('12 min');
		expect(duration(5.5 * 3600)).toBe('5.5 h');
		expect(duration(3 * 86400)).toBe('3 d');
	});
});

describe('cohortTable', () => {
	it('turns counts into shares and leaves weeks that have not started empty', () => {
		const t = cohortTable(
			[
				{ week: '2027-03-01', size: 4, k: 0, n: 4 },
				{ week: '2027-03-01', size: 4, k: 2, n: 1 },
				{ week: '2027-03-15', size: 2, k: null, n: null }
			],
			new Date('2027-03-16T12:00:00Z')
		);
		expect(t.width).toBe(3);
		expect(t.rows).toEqual([
			{ week: '2027-03-01', size: 4, cells: [1, 0, 0.25] },
			{ week: '2027-03-15', size: 2, cells: [0] }
		]);
	});

	it('is empty without cohorts', () =>
		expect(cohortTable([], new Date())).toEqual({ width: 0, rows: [] }));
});

describe('stuck', () => {
	const row = (
		exercise: string,
		started: number,
		completed: number,
		runs = 0,
		aged = 0,
		stale = 0
	) => ({
		exercise,
		started,
		completed,
		runs,
		aged,
		stale
	});

	it('ranks low completion, many check runs per completion and abandonment', () => {
		const s = stuck([
			row('a', 10, 9, 18, 10, 1),
			row('b', 10, 2, 40, 10, 6),
			row('c', 8, 0, 12, 8, 8),
			row('small', 4, 0, 30, 4, 4)
		]);
		expect(s.unfinished.map((r) => [r.exercise, r.score])).toEqual([
			['c', 1],
			['b', 0.8],
			['a', 0.1]
		]);
		// No completion yet ranks first.
		expect(s.runs.map((r) => [r.exercise, r.score])).toEqual([
			['c', Infinity],
			['b', 20],
			['a', 2]
		]);
		expect(s.abandoned.map((r) => r.exercise)).toEqual(['c', 'b', 'a']);
	});

	it('keeps ten and leaves out exercises without enough learners or abandonment data', () => {
		const many = Array.from({ length: 12 }, (_, i) => row(`e${i}`, 5 + i, i, 0, 0, 0));
		const s = stuck(many);
		expect(s.unfinished).toHaveLength(10);
		expect(s.runs).toEqual([]);
		expect(s.abandoned).toEqual([]);
	});
});

describe('featureTable', () => {
	it('lists every feature in order with its share of active learners', () => {
		const t = featureTable([
			{ key: '_active', uses: 0, learners: 4 },
			{ key: 'hint_open', uses: 9, learners: 2 },
			{ key: 'workshop_create', uses: 1, learners: 1 }
		]);
		expect(t.active).toBe(4);
		expect(t.rows.map((r) => r.key)).toEqual(FEATURES.map(([k]) => k));
		expect(t.rows.find((r) => r.key === 'hint_open')).toMatchObject({ uses: 9, share: 0.5 });
		expect(t.rows.find((r) => r.key === 'env_start')).toMatchObject({ uses: 0, share: 0 });
	});

	it('has no shares without active learners', () =>
		expect(featureTable([]).rows.every((r) => r.share === null)).toBe(true));
	it('gives invite sign-ups no share: inviters need not be active', () => {
		const t = featureTable([
			{ key: '_active', uses: 0, learners: 4 },
			{ key: 'invite_signup', uses: 9, learners: 9 }
		]);
		expect(t.rows.find((r) => r.key === 'invite_signup')).toMatchObject({
			learners: 9,
			share: null
		});
	});
});
