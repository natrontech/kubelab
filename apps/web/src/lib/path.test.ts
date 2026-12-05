import { describe, expect, it } from 'vitest';
import { nextCourse } from './path.ts';

const course = (id: string, after: string[], completed: number, total = 4) => ({
	id,
	after,
	completed,
	total
});

describe('nextCourse', () => {
	const path = (linux: number, containers: number, k8s: number, adv: number) => [
		course('linux', [], linux),
		course('containers', ['linux'], containers),
		course('k8s', ['containers'], k8s),
		course('advanced', ['k8s'], adv)
	];

	it('waits until a course is finished', () => {
		expect(nextCourse(path(0, 0, 0, 0))).toBeNull();
		expect(nextCourse(path(3, 0, 2, 0))).toBeNull();
	});

	it('follows the finished course', () => {
		expect(nextCourse(path(4, 0, 0, 0))?.id).toBe('containers');
		expect(nextCourse(path(4, 4, 1, 0))?.id).toBe('k8s');
	});

	it('skips ahead for learners who skipped the start', () => {
		expect(nextCourse(path(0, 0, 4, 0))?.id).toBe('advanced');
	});

	it('needs every course in after', () => {
		const c = [course('a', [], 4), course('b', [], 0), course('c', ['a', 'b'], 0)];
		expect(nextCourse(c)).toBeNull();
	});

	it('ends when the path is done', () => {
		expect(nextCourse(path(4, 4, 4, 4))).toBeNull();
	});
});
