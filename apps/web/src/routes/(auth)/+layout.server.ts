import { redirect } from '@sveltejs/kit';
import { socialProviders } from '#lib/server/auth.ts';

export const load = ({ locals, url }) => {
	if (locals.user && !url.pathname.startsWith('/reset-password')) redirect(303, '/app');
	return { providers: socialProviders };
};
