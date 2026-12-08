// Which lab change becomes a notification. The lab page feeds one snapshot per change
// (poll answer or clock tick); each change fires once because it compares two snapshots.
import type { EnvStatus } from '#lib/env.svelte.ts';

export type Notice = { title: string; body: string };

export type LabSnap = {
	/** starting: booting or running the exercise setup. none: no lab, or not polled yet. */
	phase: 'starting' | 'ready' | 'stopping' | 'none';
	/** Minutes to the session limit. */
	sessionLeft: number;
	/** Minutes to the idle stop while its warning shows, else 0. */
	idleMin: number;
	/** This lab is saved when it stops. */
	saved: boolean;
	/** The plan's lab hours run out with this session. */
	hoursOut: boolean;
	exercise: string;
	/** What the stopped screen says, if the lab stopped on its own or did not start. */
	stopped: Notice | null;
};

const TITLES: Record<string, string> = {
	idle: 'Lab stopped after idle time',
	'session limit': 'Session ended',
	'vm lost': 'Your lab stopped responding',
	'vm off': 'Your lab VM was shut down'
};

/** The stopped screen's title for a stop reason from /api/env. */
export const stopTitle = (reason: string | null | undefined) =>
	TITLES[reason ?? ''] ?? 'Lab stopped';

/** The stopped screen's news. Null while a lab exists, and after the learner's own Stop. */
export function stopNotice(s: EnvStatus | null, minutesLeft: number): Notice | null {
	if (!s || s.env) return null;
	if (s.lastError === 'no capacity')
		return {
			title: 'No lab VM was free',
			body: 'Every lab VM stayed busy for 10 minutes. Try again in a few minutes.'
		};
	if (s.lastError)
		return { title: 'Your lab did not start', body: 'This is on our side. Try again.' };
	if (!s.stopReason) return null;
	if (minutesLeft <= 0)
		return { title: 'You used all your lab hours', body: 'Your progress stays.' };
	return {
		title: stopTitle(s.stopReason),
		body: s.saved ? 'Your work is saved.' : 'This lab was not saved.'
	};
}

const min = (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'}`;

export function labNotice(prev: LabSnap | null, next: LabSnap): Notice | null {
	if (!prev) return null;
	if (prev.phase === 'starting' && next.phase === 'ready')
		return { title: 'Your lab is ready', body: next.exercise };
	if (prev.phase === 'ready' && next.phase === 'ready') {
		// A throttled tab can skip past both marks: the nearer one wins.
		const m = [2, 10].find((m) => prev.sessionLeft > m && next.sessionLeft <= m);
		if (m)
			return {
				title: `Session ends in ${min(m)}`,
				body: [
					next.saved ? 'Your work is saved when it stops.' : 'This lab is not saved.',
					next.hoursOut && 'Your lab hours run out with it.'
				]
					.filter(Boolean)
					.join(' ')
			};
		if (!prev.idleMin && next.idleMin)
			return {
				title: `Your idle lab stops in ${min(next.idleMin)}`,
				body: 'No activity for a while. Open KubeLab and choose Keep running.'
			};
	}
	if (prev.phase !== 'none' && next.phase === 'none') return next.stopped;
	return null;
}
