import { redirect } from '@sveltejs/kit';
import { socialProviders } from '#lib/server/auth.ts';

export const load = ({ locals, url }) => {
	if (locals.user && !/^\/(reset-password|confirm-email)/.test(url.pathname))
		redirect(303, '/app');
	return { providers: socialProviders };
};
