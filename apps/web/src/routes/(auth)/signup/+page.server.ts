import { dev } from '$app/env';
import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, eq } from 'drizzle-orm';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { account, user } from '#lib/server/db/schema.ts';
import { captchaEnabled, captchaPassed } from '#lib/server/altcha.ts';
import { isDisposable } from '#lib/server/disposable.ts';
import { safeNext } from '#lib/next.ts';
import { mark } from '#lib/goals.ts';
import { client, inbox, wait as limited } from '#lib/server/limit.ts';
import { REF_COOKIE } from '#lib/server/referral.ts';

export const load = ({ cookies }) => ({
	captcha: captchaEnabled,
	invited: !!cookies.get(REF_COOKIE)
});

export const actions = {
	default: async (event) => {
		const f = await event.request.formData();
		const name = String(f.get('name') ?? '')
			.trim()
			.slice(0, 100);
		const email = String(f.get('email') ?? '')
			.trim()
			.toLowerCase();
		const password = String(f.get('password') ?? '');
		const values = { name, email };
		if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
			return fail(400, { ...values, error: 'Enter your name and a valid email.' });
		if (password.length < 10 || password.length > 128)
			return fail(400, { ...values, error: 'Use 10 to 128 characters for your password.' });
		if (!f.get('terms'))
			return fail(400, {
				...values,
				error: 'Please accept the terms and the privacy policy.'
			});
		if (isDisposable(email))
			return fail(400, { ...values, error: 'Please use a permanent email address.' });
		if (!(await captchaPassed(f)))
			return fail(400, {
				...values,
				error: 'The spam check did not pass. Wait a second and try again.'
			});
		// Dev and e2e sign up from one address many times an hour. A class behind one NAT
		// signs up together, so the network gets more than one inbox.
		const wait = dev
			? 0
			: limited(`signup:${client(event)}`, 30) || limited(`signup:${inbox(email)}`, 3);
		if (wait)
			return fail(429, {
				...values,
				error: `Too many sign-ups. Try again in ${wait} minute${wait === 1 ? '' : 's'}.`
			});
		// A plan picked on /pricing survives sign-up: the verification link opens checkout.
		const plan = event.url.searchParams.get('plan') ?? '';
		const callbackURL = mark(
			/^(pro-(month|year)|pass|team)$/.test(plan)
				? `/pricing?checkout=${plan}`
				: safeNext(event.url.searchParams.get('next')),
			'welcome',
			'email'
		);
		// Someone signed up with this address before and never confirmed it. That password is
		// unproven: the owner's click on the link would confirm a stranger's password. Drop it
		// and send the link again; the owner signs in through it and sets a password later.
		const [pending] = await db
			.select({ id: user.id })
			.from(user)
			.where(and(eq(user.email, email), eq(user.emailVerified, false)));
		try {
			if (pending) {
				await db
					.delete(account)
					.where(
						and(eq(account.userId, pending.id), eq(account.providerId, 'credential'))
					);
				await auth.api.sendVerificationEmail({ body: { email, callbackURL } });
			} else
				await auth.api.signUpEmail({
					body: { name, email, password, callbackURL },
					headers: event.request.headers
				});
		} catch (e) {
			// Do not reveal whether an account exists.
			if (!(e instanceof APIError)) throw e;
		}
		// The address goes in a short-lived cookie, never in the URL.
		event.cookies.set('kl_check', email, {
			path: '/check-email',
			httpOnly: true,
			sameSite: 'lax',
			maxAge: 600
		});
		redirect(303, '/check-email');
	}
};
