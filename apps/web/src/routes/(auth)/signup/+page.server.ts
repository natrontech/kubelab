import { dev } from '$app/env';
import { fail, redirect } from '@sveltejs/kit';
import { APIError, getIP } from 'better-auth/api';
import { auth } from '#lib/server/auth.ts';
import { captchaEnabled, captchaPassed } from '#lib/server/altcha.ts';
import { isDisposable } from '#lib/server/disposable.ts';
import { safeNext } from '#lib/next.ts';
import { mark } from '#lib/goals.ts';

// ponytail: per-process limit; move to Postgres if we run more than one replica.
const recent = new Map<string, number[]>();
/** Five sign-ups per address and hour. Returns the minutes to wait, or 0. */
function signupWait(ip: string, now = Date.now()) {
	const hits = (recent.get(ip) ?? []).filter((t) => now - t < 3600_000);
	recent.set(ip, hits);
	if (hits.length >= 5) return Math.ceil((hits[0] + 3600_000 - now) / 60_000);
	hits.push(now);
	return 0;
}

export const load = () => ({ captcha: captchaEnabled });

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
		if (password.length < 10)
			return fail(400, { ...values, error: 'Use at least 10 characters for your password.' });
		if (!f.get('terms'))
			return fail(400, {
				...values,
				error: 'Please accept the terms and the privacy policy.'
			});
		if (isDisposable(email))
			return fail(400, { ...values, error: 'Please use a permanent email address.' });
		if (!(await captchaPassed(event)))
			return fail(400, {
				...values,
				error: 'The spam check did not pass. Wait a second and try again.'
			});
		// Dev and e2e sign up from one address many times an hour.
		const wait = dev
			? 0
			: signupWait(getIP(event.request.headers, auth.options) ?? event.getClientAddress());
		if (wait)
			return fail(429, {
				...values,
				error: `Too many sign-ups from your network. Try again in ${wait} minute${wait === 1 ? '' : 's'}.`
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
		try {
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
