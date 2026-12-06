import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parse } from 'yaml';
import { CONTENT_DIR } from '$app/env/private';
import { catalog } from '#lib/server/catalog.ts';
import { covers, type Domain } from '#lib/curriculum.ts';

type Curriculum = {
	exam: string;
	version: string;
	domains: {
		name: string;
		weight: number;
		competencies: { name: string; concepts: string[] }[];
	}[];
};

const cache: Record<string, { exam: string; version: string; domains: Domain[] }> = {};

/** The exam's domains with the public exercises that practice each competency. */
export function coverage(exam: string) {
	if (cache[exam]) return cache[exam];
	const m: Curriculum = parse(
		readFileSync(join(resolve(CONTENT_DIR), 'curriculum', `${exam}.yaml`), 'utf8')
	);
	const exercises = catalog().flatMap((c) => c.exercises);
	return (cache[exam] = {
		exam: m.exam,
		version: m.version,
		domains: m.domains.map((d) => ({
			name: d.name,
			weight: d.weight,
			competencies: d.competencies.map((c) => ({
				name: c.name,
				exercises: exercises
					.filter((e) => covers(e.concepts, c.concepts))
					.map((e) => ({ id: e.id, title: e.title }))
			}))
		}))
	});
}
