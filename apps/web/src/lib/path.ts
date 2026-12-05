// Learning paths, rule-based. A course follows the courses in its `after` list
// (course.yaml), so Linux basics leads to Containers, Containers to Kubernetes basics.

type C = { id: string; after: string[]; completed: number; total: number };

const finished = (c: C) => c.total > 0 && c.completed >= c.total;

/**
 * The next course on the learner's path: the first unfinished course, in catalog order,
 * whose `after` courses are all finished. Null until the learner finishes a course
 * that another course follows.
 */
export function nextCourse<T extends C>(courses: T[]): T | null {
	const done = new Set(courses.filter(finished).map((c) => c.id));
	return (
		courses.find(
			(c) => !done.has(c.id) && c.after.length && c.after.every((a) => done.has(a))
		) ?? null
	);
}
