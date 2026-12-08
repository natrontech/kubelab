// Learning paths, rule-based. A course follows the courses in its `after` list
// (course.yaml), so Linux basics leads to Containers, Containers to Kubernetes basics.

type C = { id: string; after: string[] };

/**
 * Each course's step on the path: 1 for a start, else one more than the highest step in
 * its `after`. Courses that follow nothing and lead nowhere (a workshop's) get no step.
 */
export function steps(courses: C[]) {
	const byId = new Map(courses.map((c) => [c.id, c]));
	const led = new Set(courses.flatMap((c) => c.after));
	const memo = new Map<string, number>();
	const step = (c: C, depth = 0): number => {
		if (memo.has(c.id)) return memo.get(c.id)!;
		// ponytail: content-lint keeps `after` acyclic; the depth cap only stops a loop.
		const before =
			depth > 20 ? [] : c.after.map((a) => byId.get(a)).filter((a) => a !== undefined);
		const n = 1 + Math.max(0, ...before.map((a) => step(a, depth + 1)));
		memo.set(c.id, n);
		return n;
	};
	return new Map(
		courses.filter((c) => c.after.length || led.has(c.id)).map((c) => [c.id, step(c)])
	);
}
