// Workshop helpers shared by the server and the browser.

/** Join code alphabet without look-alikes (0/O, 1/I/L). */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** "abcd efgh", "ABCDEFGH" → "ABCD-EFGH". Partial input keeps what is there. */
export function formatCode(s: string) {
	const c = s
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, '')
		.slice(0, 8);
	return c.length > 4 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

export const isCode = (s: string) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(s);

const dayFmt = new Intl.DateTimeFormat('en-GB', {
	weekday: 'short',
	day: 'numeric',
	month: 'short'
});
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export const day = (t: number | Date) => dayFmt.format(t);
export const time = (t: number | Date) => timeFmt.format(t);

/** "Thu 4 Dec, 09:00 to 13:00", with the end day when it differs. */
export function span(start: number | Date, end: number | Date) {
	const sameDay = day(start) === day(end);
	return `${day(start)}, ${time(start)} to ${sameDay ? '' : day(end) + ', '}${time(end)}`;
}

/** Elapsed time in short words: "12 s", "3 min", "2 h". */
export function ago(ms: number) {
	const s = Math.max(0, Math.round(ms / 1000));
	if (s < 60) return `${s} s`;
	if (s < 3600) return `${Math.floor(s / 60)} min`;
	return `${Math.floor(s / 3600)} h`;
}
