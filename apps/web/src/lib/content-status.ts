// Content status rules for the admin page: when an exercise needs a look.
export type ContentCounts = { started: number; completed: number; runs: number; passing: number };

/** Below this many starts or check runs, a rate says nothing yet. */
export const MIN_SAMPLE = 5;
/** Fewer than half of the starters finish, or fewer than a third of check runs pass. */
export const WEAK_COMPLETION = 0.5;
export const WEAK_PASS = 1 / 3;

export function contentRow(id: string, title: string, c?: ContentCounts) {
	const { started = 0, completed = 0, runs = 0, passing = 0 } = c ?? {};
	const completion = started ? Math.min(1, completed / started) : null;
	const pass = runs ? passing / runs : null;
	const reasons: string[] = [];
	if (started >= MIN_SAMPLE && completion !== null && completion < WEAK_COMPLETION)
		reasons.push('few finish');
	if (runs >= MIN_SAMPLE && pass !== null && pass < WEAK_PASS) reasons.push('checks rarely pass');
	return { id, title, started, completed, runs, passing, completion, pass, reasons };
}
