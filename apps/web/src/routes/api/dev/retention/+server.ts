import { dev } from '$app/env';
import { error, json } from '@sveltejs/kit';
import { inactiveAccounts, unconfirmedAccounts } from '#lib/server/account.ts';
import { unusedClients } from '#lib/server/mcp/oauth.ts';

// Dev and e2e only: run the retention job now instead of waiting a day.
export const GET = async ({ url }) => {
	if (!dev) error(404, 'Not found.');
	const at = url.searchParams.get('at');
	const now = at ? new Date(at) : new Date();
	try {
		return json({
			...(await inactiveAccounts(now)),
			unconfirmed: await unconfirmedAccounts(now),
			clients: await unusedClients(now)
		});
	} catch (e) {
		return json({ error: String(e) }, { status: 500 });
	}
};
