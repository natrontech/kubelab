import { redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { auth } from '#lib/server/auth.ts';
import { track } from '#lib/server/events.ts';

// The impersonation banner posts here. Better Auth swaps the admin's own session
// back in; if that session is gone, the admin signs in again.
export const POST = async ({ locals, request }) => {
	const by = locals.session?.impersonatedBy;
	if (!by) redirect(303, '/app');
	const learner = locals.user!.id;
	try {
		await auth.api.stopImpersonating({ headers: request.headers });
	} catch (e) {
		if (!(e instanceof APIError)) throw e;
		await auth.api.signOut({ headers: request.headers });
		await track('admin_impersonate_stop', by, { user: learner });
		redirect(303, '/login?next=/admin/users');
	}
	await track('admin_impersonate_stop', by, { user: learner });
	redirect(303, `/admin/users/${learner}`);
};
