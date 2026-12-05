// Exam coverage: which competencies in content/curriculum/*.yaml no task covers.
// A task covers a competency when one of its concepts equals a listed concept or
// starts with it plus a dot. Usage: node scripts/content-gaps.ts [content dir]
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { loadPacks } from '../src/lib/server/content.ts';

type Map = {
	exam: string;
	version: string;
	domains: {
		name: string;
		weight: number;
		competencies: { name: string; concepts: string[] }[];
	}[];
};

const root = process.argv[2] ?? '../../content';
const tasks = loadPacks([root]).flatMap((c) => c.exercises);
const covering = (concepts: string[]) =>
	tasks.filter((t) =>
		t.concepts.some((c) => concepts.some((p) => c === p || c.startsWith(`${p}.`)))
	);

const dir = join(root, 'curriculum');
for (const f of readdirSync(dir).filter((f) => f.endsWith('.yaml'))) {
	const m: Map = parse(readFileSync(join(dir, f), 'utf8'));
	let hit = 0;
	let all = 0;
	let weight = 0;
	console.log(`${m.exam} ${m.version}`);
	for (const d of m.domains) {
		const rows = d.competencies.map((c) => ({ name: c.name, n: covering(c.concepts).length }));
		const h = rows.filter((r) => r.n).length;
		hit += h;
		all += rows.length;
		weight += (d.weight * h) / rows.length;
		console.log(`  ${String(d.weight).padStart(2)}%  ${d.name}: ${h}/${rows.length}`);
		for (const r of rows) console.log(`        ${r.n ? `${r.n} tasks` : 'missing'}  ${r.name}`);
	}
	console.log(`  ${hit}/${all} competencies, ${Math.round(weight)}% of the exam weight\n`);
}
