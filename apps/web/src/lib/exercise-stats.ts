/** One learner's own record on one solved exercise. Never about other learners. */
export type ExerciseStats = {
	/** Wall time from the first start to the solve; null when it spans more than 3 h. */
	minutes: number | null;
	checks: number;
	failed: number;
	hints: number;
	solution: boolean;
	resets: number;
};

const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** "Solved in 12 min · 3 checks, 2 failed · 1 hint · 1 reset" */
export function statsLine(s: ExerciseStats) {
	return [
		s.minutes === null
			? ''
			: `Solved in ${s.minutes < 1 ? 'under a minute' : `${s.minutes} min`}`,
		s.checks ? n(s.checks, 'check') + (s.failed ? `, ${s.failed} failed` : '') : '',
		s.hints ? n(s.hints, 'hint') : '',
		s.solution ? 'solution viewed' : '',
		s.resets ? n(s.resets, 'reset') : ''
	]
		.filter(Boolean)
		.join(' · ');
}
