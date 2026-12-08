import { dev } from '$app/env';
import { error, json } from '@sveltejs/kit';
import { streakReminders, withdrawalReceipts, workshopReminders } from '#lib/server/mail-jobs.ts';
import { mailUnread } from '#lib/server/support.ts';

// Dev and e2e only: run the reminder jobs now instead of waiting for the timer.
export const GET = async ({ url }) => {
	if (!dev) error(404, 'Not found.');
	const at = url.searchParams.get('at');
	const now = at ? new Date(at) : new Date();
	try {
		return json({
			streak: await streakReminders(now),
			workshop: await workshopReminders(now),
			withdrawal: await withdrawalReceipts(now),
			support: await mailUnread(now)
		});
	} catch (e) {
		return json({ error: String(e) }, { status: 500 });
	}
};
