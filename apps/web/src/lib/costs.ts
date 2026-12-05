// The admin cost view: billed VM hours per day and size, with an estimate only
// when the hourly price per size is configured (LAB_HOUR_PRICE).
const ORDER = ['small', 'medium', 'large'];

export type HourRow = { day: string; size: string | null; hours: number };
export type HourPrice = { currency: string; sizes: Record<string, number> } | null;

export function costView(rows: HourRow[], price: HourPrice) {
	const sizes = [...new Set(rows.flatMap((r) => (r.size && r.hours ? [r.size] : [])))].sort(
		(a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b)
	);
	const byDay = new Map<string, Record<string, number>>();
	for (const r of rows) {
		const d = byDay.get(r.day) ?? {};
		if (r.size) d[r.size] = (d[r.size] ?? 0) + r.hours;
		byDay.set(r.day, d);
	}
	const cost = (h: Record<string, number>) =>
		Object.entries(h).reduce((sum, [s, n]) => sum + n * (price?.sizes[s] ?? 0), 0);
	const days = [...byDay].map(([day, hours]) => ({
		day,
		hours,
		total: Object.values(hours).reduce((a, b) => a + b, 0),
		cost: price ? cost(hours) : null
	}));
	const totals: Record<string, number> = {};
	for (const d of days)
		for (const [s, n] of Object.entries(d.hours)) totals[s] = (totals[s] ?? 0) + n;
	return {
		sizes,
		days,
		totals,
		total: days.reduce((a, d) => a + d.total, 0),
		price: price && {
			currency: price.currency,
			total: cost(totals),
			unpriced: sizes.filter((s) => price.sizes[s] === undefined)
		}
	};
}
