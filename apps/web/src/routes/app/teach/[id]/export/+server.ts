import { requireUser } from '#lib/server/api.ts';
import { consoleData, managedWorkshop } from '#lib/server/workshop.ts';

const STATUS = { done: 'done', partial: 'in progress', none: 'not started', help: 'needs help' };

/** Quotes a CSV field and defuses spreadsheet formulas in names. */
function cell(v: unknown) {
	let s = String(v ?? '');
	if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
	return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per participant per exercise. Names only: trainers never see emails. */
export const GET = async (event) => {
	const w = await managedWorkshop(requireUser(event), event.params.id);
	const d = await consoleData(w);
	const lines = [
		[
			'participant',
			'exercise_number',
			'exercise',
			'status',
			'checks_passed',
			'checks_total',
			'minutes_to_complete'
		]
	];
	for (const r of d.rows)
		d.exercises.forEach((e, i) => {
			const c = r.cells[i];
			lines.push([
				r.name,
				String(i + 1),
				e.title,
				c.done ? 'done' : STATUS[c.s],
				String(c.done ? c.total : c.passed),
				String(c.total),
				c.min == null ? '' : String(c.min)
			]);
		});
	// The byte order mark tells Excel the file is UTF-8. Without it, "Müller" reads "MÃ¼ller".
	const csv = lines.map((l) => l.map(cell).join(',')).join('\r\n');
	return new Response(`﻿${csv}\r\n`, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="workshop-${w.code}.csv"`,
			'cache-control': 'no-store'
		}
	});
};
