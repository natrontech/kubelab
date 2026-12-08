import { describe, expect, it } from 'vitest';
import type { EnvStatus } from '#lib/env.svelte.ts';
import { labNotice, stopNotice, type LabSnap } from './lab-notices.ts';

const snap = (s: Partial<LabSnap> = {}): LabSnap => ({
	phase: 'ready',
	sessionLeft: 60,
	idleMin: 0,
	saved: true,
	hoursOut: false,
	exercise: 'Run a pod',
	stopped: null,
	...s
});

// Feeds snapshots in order, like the lab page does, and collects the titles that fire.
function run(...snaps: LabSnap[]) {
	let prev: LabSnap | null = null;
	const fired: string[] = [];
	for (const s of snaps) {
		const n = labNotice(prev, s);
		if (n) fired.push(n.title);
		prev = s;
	}
	return fired;
}

const stoppedIdle = { title: 'Lab stopped after idle time', body: 'Your work is saved.' };

describe('labNotice', () => {
	it('fires ready once after a boot or a setup', () => {
		expect(
			run(
				snap({ phase: 'none' }),
				snap({ phase: 'starting' }),
				snap({ phase: 'starting' }),
				snap(),
				snap()
			)
		).toEqual(['Your lab is ready']);
		expect(labNotice(snap({ phase: 'starting' }), snap())?.body).toBe('Run a pod');
	});

	it('stays quiet on load: the first answer is no change', () => {
		expect(run(snap({ phase: 'none' }), snap({ sessionLeft: 8, idleMin: 3 }))).toEqual([]);
		expect(run(snap({ phase: 'none' }), snap({ phase: 'none', stopped: stoppedIdle }))).toEqual(
			[]
		);
	});

	it('warns at 10 and 2 minutes to the session limit, once each', () => {
		const left = [12, 11, 10, 9, 3, 2, 1].map((m) => snap({ sessionLeft: m }));
		expect(run(...left)).toEqual(['Session ends in 10 minutes', 'Session ends in 2 minutes']);
	});

	it('takes the nearer mark when a throttled tab skips both', () => {
		expect(run(snap({ sessionLeft: 11 }), snap({ sessionLeft: 1 }))).toEqual([
			'Session ends in 2 minutes'
		]);
	});

	it('says whether the work is saved and whether the hours run out', () => {
		const n = labNotice(snap({ sessionLeft: 11 }), snap({ sessionLeft: 10, saved: false }));
		expect(n?.body).toBe('This lab is not saved.');
		const out = labNotice(snap({ sessionLeft: 3 }), snap({ sessionLeft: 2, hoursOut: true }));
		expect(out?.body).toBe('Your work is saved when it stops. Your lab hours run out with it.');
	});

	it('warns once per idle warning, and again after Keep running', () => {
		expect(
			run(snap(), snap({ idleMin: 3 }), snap({ idleMin: 2 }), snap(), snap({ idleMin: 1 }))
		).toEqual(['Your idle lab stops in 3 minutes', 'Your idle lab stops in 1 minute']);
	});

	it('reports a stop with its reason once', () => {
		expect(
			run(
				snap(),
				snap({ phase: 'stopping' }),
				snap({ phase: 'none', stopped: stoppedIdle }),
				snap({ phase: 'none', stopped: stoppedIdle })
			)
		).toEqual(['Lab stopped after idle time']);
		// Polled every 30 s: ready can go straight to gone.
		expect(run(snap(), snap({ phase: 'none', stopped: stoppedIdle }))).toEqual([
			'Lab stopped after idle time'
		]);
	});

	it('stays quiet after the learner stops the lab', () => {
		expect(run(snap(), snap({ phase: 'stopping' }), snap({ phase: 'none' }))).toEqual([]);
	});

	it('reports a start that failed while waiting', () => {
		const failed = { title: 'Your lab did not start', body: '' };
		expect(run(snap({ phase: 'starting' }), snap({ phase: 'none', stopped: failed }))).toEqual([
			'Your lab did not start'
		]);
	});
});

describe('stopNotice', () => {
	const status = (s: Partial<EnvStatus>) =>
		({ env: null, lastError: null, stopReason: null, saved: true, ...s }) as EnvStatus;

	it('is null while a lab exists and after the learner stopped it', () => {
		expect(stopNotice(status({ env: {} as EnvStatus['env'] }), 60)).toBeNull();
		expect(stopNotice(status({}), 60)).toBeNull();
		expect(stopNotice(null, 60)).toBeNull();
	});

	it('uses the stopped screen titles', () => {
		expect(stopNotice(status({ stopReason: 'session limit' }), 60)?.title).toBe(
			'Session ended'
		);
		expect(stopNotice(status({ stopReason: 'vm off' }), 60)?.title).toBe(
			'Your lab VM was shut down'
		);
		expect(stopNotice(status({ stopReason: 'account suspended' }), 60)?.title).toBe(
			'Lab stopped'
		);
		expect(stopNotice(status({ stopReason: 'session limit' }), 0)?.title).toBe(
			'You used all your lab hours'
		);
		expect(stopNotice(status({ lastError: 'no capacity' }), 60)?.title).toBe(
			'No lab VM was free'
		);
		expect(stopNotice(status({ stopReason: 'idle', saved: false }), 60)?.body).toBe(
			'This lab was not saved.'
		);
	});
});
