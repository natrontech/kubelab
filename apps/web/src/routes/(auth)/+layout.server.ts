import { redirect } from '@sveltejs/kit';
import { socialProviders } from '#lib/server/auth.ts';

export const load = ({ locals, url, setHeaders }) => {
	// Sign-in steps are no search results, and /signup?next=… would be dozens of duplicates.
	setHeaders({ 'x-robots-tag': 'noindex' });
	// url keeps the /de prefix; reroute only picks the route.
	if (locals.user && !/^(\/de)?\/(reset-password|confirm-email)/.test(url.pathname))
		redirect(303, '/app');
	return { providers: socialProviders };
};
