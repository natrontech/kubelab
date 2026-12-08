import { FEEDBACK_DIR } from '$app/env/private';

export const load = ({ locals }) => ({
	user: locals.user
		? {
				id: locals.user.id,
				name: locals.user.name,
				email: locals.user.email,
				// The Help panel says whether replies also come by mail (support.ts mailUnread).
				emailVerified: locals.user.emailVerified,
				role: locals.user.role,
				image: locals.user.image
			}
		: null,
	// An admin signed in as this user (Better Auth admin plugin): the banner shows.
	impersonating: Boolean(locals.session?.impersonatedBy),
	feedback: Boolean(FEEDBACK_DIR)
});
