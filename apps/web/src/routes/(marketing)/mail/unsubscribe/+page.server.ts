import { fail } from '@sveltejs/kit';
import { reminderFrom, stopReminder } from '#lib/server/mail-jobs.ts';

const reminder = (url: URL) => reminderFrom(url.searchParams.get('t') ?? '');

// GET only shows a button: mail scanners open links, people press buttons. Mail providers
// POST here for RFC 8058 one-click unsubscribe (csrf.ts lets them in).
export const load = ({ url }) => ({ kind: reminder(url)?.kind ?? null });

export const actions = {
	default: async ({ url }) => {
		const r = reminder(url);
		if (!r) return fail(400, { error: true });
		await stopReminder(r.kind, r.userId);
		return { done: true };
	}
};
