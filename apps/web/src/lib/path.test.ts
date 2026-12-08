import { describe, expect, it } from 'vitest';
import { steps } from './path.ts';

describe('steps', () => {
	it('numbers the path and gives a fork one step', () => {
		const s = steps([
			{ id: 'linux', after: [] },
			{ id: 'containers', after: ['linux'] },
			{ id: 'k8s', after: ['containers'] },
			{ id: 'advanced', after: ['k8s'] },
			{ id: 'admin', after: ['advanced'] },
			{ id: 'security', after: ['advanced'] },
			{ id: 'workshop', after: [] }
		]);
		expect([...s]).toEqual([
			['linux', 1],
			['containers', 2],
			['k8s', 3],
			['advanced', 4],
			['admin', 5],
			['security', 5]
		]);
	});

	it('takes the longest way in when a course follows two', () => {
		const s = steps([
			{ id: 'a', after: [] },
			{ id: 'b', after: ['a'] },
			{ id: 'c', after: ['a', 'b'] }
		]);
		expect(s.get('c')).toBe(3);
	});
});
