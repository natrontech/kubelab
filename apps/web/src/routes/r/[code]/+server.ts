import { redirect } from '@sveltejs/kit';
import { inviter, REF_COOKIE } from '#lib/server/referral.ts';

// An invite link: remember the code until sign-up, then show the sign-up form.
export const GET = async ({ params, cookies, locals }) => {
	if (locals.user) redirect(303, '/app');
	if (await inviter(params.code))
		cookies.set(REF_COOKIE, params.code, {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			maxAge: 30 * 86_400
		});
	redirect(303, '/signup');
};
