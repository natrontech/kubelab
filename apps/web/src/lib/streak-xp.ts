// Pure progress rules, unit tested in progress.test.ts.

/** XP after hint and solution penalties: each hint costs 20%, the solution all of it. */
export function earnedXp(base: number, hintsUsed: number, solutionViewed: boolean) {
	if (solutionViewed) return 0;
	return Math.max(Math.round(base * 0.3), Math.round(base * (1 - 0.2 * hintsUsed)));
}

/** Consecutive days with XP, ending today or yesterday. Days and today are in the learner's time zone. */
export function streakFromDays(days: string[], today = new Date()) {
	const set = new Set(days);
	const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
	const key = (x: Date) => x.toISOString().slice(0, 10);
	if (!set.has(key(d))) d.setUTCDate(d.getUTCDate() - 1);
	let n = 0;
	while (set.has(key(d))) {
		n++;
		d.setUTCDate(d.getUTCDate() - 1);
	}
	return n;
}

/** The days (YYYY-MM-DD) in a time zone on which something happened, each once. */
export function daysIn(at: Date[], tz: string) {
	const day = new Intl.DateTimeFormat('en-CA', { timeZone: tz });
	return [...new Set(at.map((d) => day.format(d)))];
}
