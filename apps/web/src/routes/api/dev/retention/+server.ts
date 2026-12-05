import { dev } from '$app/env';
import { error, json } from '@sveltejs/kit';
import { inactiveAccounts } from '#lib/server/account.ts';

// Dev and e2e only: run the retention job now instead of waiting a day.
export const GET = async () => {
	if (!dev) error(404, 'Not found.');
	try {
		return json(await inactiveAccounts());
	} catch (e) {
		return json({ error: String(e) }, { status: 500 });
	}
};
