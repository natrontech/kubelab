// Exam coverage (content/curriculum/*.yaml). An exercise covers a competency when one
// of its concepts equals a listed concept or starts with it plus a dot, as in
// scripts/content-gaps.ts.

/** Exams with a page of their own (/ckad, /cka, /cks). */
export const EXAM_PAGES = ['ckad', 'cka', 'cks'] as const;
export const covers = (concepts: string[], listed: string[]) =>
	concepts.some((c) => listed.some((p) => c === p || c.startsWith(`${p}.`)));

export type Domain = {
	name: string;
	weight: number;
	competencies: { name: string; exercises: { id: string; title: string }[] }[];
};

/** Competencies with at least one exercise, of all. */
export function tally(domains: Domain[]) {
	const all = domains.flatMap((d) => d.competencies);
	return { covered: all.filter((c) => c.exercises.length).length, total: all.length };
}

/** Per domain, heaviest first: topics a solved exercise covers, of all topics. */
export function practiced(domains: Domain[], solved: (id: string) => boolean) {
	return domains
		.map((d) => ({
			name: d.name,
			weight: d.weight,
			done: d.competencies.filter((c) => c.exercises.some((e) => solved(e.id))).length,
			total: d.competencies.length
		}))
		.sort((a, b) => b.weight - a.weight);
}
