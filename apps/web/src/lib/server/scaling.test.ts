import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/server/db/index.ts', () => ({ db: {} }));
const { sentence } = await import('./scaling.ts');

const row = {
	id: '',
	at: 0,
	size: 'small',
	action: 'create',
	reason: 'below_target',
	idle: 2,
	busy: 1,
	target: 3,
	lambda: 4.1,
	reserved: 0,
	minPool: 2
};

describe('sentence', () => {
	it('says why the pool grew', () => {
		expect(sentence(row)).toBe(
			'Created 1 small: 2 idle, target 3 (expected 4.1 lab starts per hour at this hour of the week).'
		);
	});
	it('names the minimum and a reservation when they set the target', () => {
		expect(sentence({ ...row, lambda: 0, target: 3, reserved: 1 })).toBe(
			'Created 1 small: 2 idle, target 3 (minimum 2, 1 reserved for a workshop).'
		);
	});
	it('explains a delete at the paid hour', () => {
		expect(sentence({ ...row, action: 'delete', reason: 'paid_hour_ending', idle: 4 })).toBe(
			'Deleted 1 idle small: its paid hour ends and the pool is above target (4 idle, target 3).'
		);
	});
	it('reads a refusal and an unknown code', () => {
		expect(sentence({ ...row, action: 'refuse', reason: 'vm_cap' })).toBe(
			'Could not create a small: the VM cap is reached (2 idle, target 3).'
		);
		expect(sentence({ ...row, action: 'shrink', reason: 'new_rule' })).toBe(
			'shrink small: new_rule (2 idle, target 3).'
		);
	});
});
