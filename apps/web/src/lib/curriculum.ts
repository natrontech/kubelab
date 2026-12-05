// Exam coverage (content/curriculum/*.yaml). An exercise covers a competency when one
// of its concepts equals a listed concept or starts with it plus a dot, as in
// scripts/content-gaps.ts.

/** Exams with a page of their own (/ckad, /cka). CKS waits until the courses cover it. */
export const EXAM_PAGES = ['ckad', 'cka'] as const;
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
