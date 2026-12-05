import { describe, expect, it } from 'vitest';
import { costView } from './costs.ts';

const rows = [
	{ day: '2026-12-01', size: null, hours: 0 },
	{ day: '2026-12-02', size: 'large', hours: 1 },
	{ day: '2026-12-02', size: 'small', hours: 5 },
	{ day: '2026-12-03', size: 'small', hours: 2 }
];

describe('costView', () => {
	it('pivots hours per day and size and keeps empty days', () => {
		const v = costView(rows, null);
		expect(v.sizes).toEqual(['small', 'large']);
		expect(v.days.map((d) => [d.day, d.total])).toEqual([
			['2026-12-01', 0],
			['2026-12-02', 6],
			['2026-12-03', 2]
		]);
		expect(v.totals).toEqual({ small: 7, large: 1 });
		expect(v.total).toBe(8);
		expect(v.price).toBeNull();
		expect(v.days[1].cost).toBeNull();
	});

	it('estimates only with a price and names sizes without one', () => {
		const v = costView(rows, { currency: 'XXX', sizes: { small: 2 } });
		expect(v.price).toEqual({ currency: 'XXX', total: 14, unpriced: ['large'] });
		expect(v.days[1].cost).toBe(10);
	});
});
