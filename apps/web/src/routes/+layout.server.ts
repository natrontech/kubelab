import { FEEDBACK_DIR } from '$app/env/private';

export const load = ({ locals }) => ({
	user: locals.user
		? {
				id: locals.user.id,
				name: locals.user.name,
				email: locals.user.email,
				role: locals.user.role,
				image: locals.user.image
			}
		: null,
	feedback: Boolean(FEEDBACK_DIR)
});
