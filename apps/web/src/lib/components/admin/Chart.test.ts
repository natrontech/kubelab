import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Chart from './Chart.svelte';

const html = (props: Parameters<typeof render<typeof Chart>>[1]['props']) =>
	render(Chart, { props }).body;

describe('Chart', () => {
	it('sums counts and names the peak for screen readers', () => {
		const out = html({
			label: 'Lab starts',
			points: [
				{ date: '2026-12-06', value: 3 },
				{ date: '2026-12-07', value: 9 },
				{ date: '2026-12-08', value: 1 }
			]
		});
		expect(out).toContain('>13<');
		expect(out).toContain(
			'aria-label="Lab starts per day, Dec 6 to Dec 8. Total 13. Peak 9 on Dec 7."'
		);
		// Gridlines at 0, half and a round maximum above the peak.
		expect(out).toMatch(/>10\s*</);
	});

	it('keeps the half gridline whole for a count of 1', () => {
		const out = html({
			label: 'First passing check',
			points: [{ date: '2026-12-08', value: 1 }]
		});
		expect(out).toMatch(/>2\s*</);
		expect(out).not.toMatch(/>0\.5\s*</);
	});

	it('averages a line and breaks it at days without a value', () => {
		const out = html({
			label: 'Start success rate',
			kind: 'line',
			format: (v: number) => `${v}%`,
			points: [
				{ date: '2026-12-06', value: 90 },
				{ date: '2026-12-07', value: null },
				{ date: '2026-12-08', value: 100 }
			]
		});
		expect(out).toContain('Daily average');
		expect(out).toContain('>95%<');
		const d = out.match(/<path d="([^"]+)" fill="none"/)![1];
		expect(d.match(/M/g)).toHaveLength(2);
	});

	it('labels months', () => {
		const out = html({
			label: 'Paid',
			month: true,
			points: [
				{ date: '2026-11-01', value: 500 },
				{ date: '2026-12-01', value: 700 }
			]
		});
		expect(out).toContain('Paid per month, Nov 2026 to Dec 2026.');
	});
});
