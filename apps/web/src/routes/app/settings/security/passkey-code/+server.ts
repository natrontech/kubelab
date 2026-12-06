import { json } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { allowPasskey } from '#lib/server/auth.ts';

/** The two-factor code for a new passkey, checked before the browser makes the credential. */
export const POST = async ({ request }) => {
	const body = await request.json().catch(() => ({}));
	try {
		await allowPasskey(request.headers, String(body?.code ?? ''));
		return json({ ok: true });
	} catch (e) {
		if (e instanceof APIError) return json({ code: e.body?.code }, { status: e.statusCode });
		throw e;
	}
};
