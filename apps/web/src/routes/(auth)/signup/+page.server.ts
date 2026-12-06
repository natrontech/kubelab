import { dev } from '$app/env';
import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { holdPassword } from '#lib/server/pending-password.ts';
import { hasEnded, workshopByCode } from '#lib/server/workshop.ts';
import { isCode } from '#lib/workshop.ts';
import { captchaEnabled, captchaPassed } from '#lib/server/altcha.ts';
import { isDisposable } from '#lib/server/disposable.ts';
import { safeNext } from '#lib/next.ts';
import { mark } from '#lib/goals.ts';
import { client, inbox, wait as limited } from '#lib/server/limit.ts';
import { REF_COOKIE } from '#lib/server/referral.ts';

/** A unique violation, however deep the adapters wrapped it. */
const duplicate = (e: unknown): boolean =>
	!!e &&
	typeof e === 'object' &&
	(('code' in e && e.code === '23505') || duplicate((e as Error).cause));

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
		const next = safeNext(event.url.searchParams.get('next'));
		// Dev and e2e sign up from one address many times an hour. A class behind one NAT
		// signs up together for its workshop, so a live join code lifts the network's cap.
		const code = /^\/join\/([\w-]+)$/.exec(next)?.[1] ?? '';
		const w = isCode(code) ? await workshopByCode(code) : null;
		const wait = dev
			? 0
			: limited(`signup:${client(event)}`, w && !hasEnded(w) ? 30 : 5) ||
				limited(`signup:${inbox(email)}`, 3);
		if (wait)
			return fail(429, {
				...values,
				error: `Too many sign-ups. Try again in ${wait} minute${wait === 1 ? '' : 's'}.`
			});
		// A plan picked on /pricing survives sign-up: the verification link opens checkout.
		const plan = event.url.searchParams.get('plan') ?? '';
		const callbackURL = mark(
			/^(pro-(month|year)|pass|team)$/.test(plan) ? `/pricing?checkout=${plan}` : next,
			'welcome',
			'email'
		);
		// The password waits until this browser confirms the address (pending-password.ts).
		// A confirmed address gets no mail; the answer must not tell it apart, so the hash
		// runs and the cookie goes out either way, and the mail is not awaited.
		const ctx = await auth.$context;
		const hash = await ctx.password.hash(password);
		const [known] = await db
			.select({ id: user.id, verified: user.emailVerified })
			.from(user)
			.where(eq(user.email, email));
		let id = known && !known.verified ? known.id : undefined;
		if (!known)
			// A parallel sign-up may create the address first: then this one is the known case.
			id = (
				await ctx.internalAdapter
					.createUser({ name, email, emailVerified: false }, { method: 'email-password' })
					.catch((e) => {
						if (!duplicate(e)) throw e;
					})
			)?.id;
		// The user hook consumes the invite cookie on create only: delete it on every path.
		event.cookies.delete(REF_COOKIE, { path: '/' });
		// The name joins with the password, at confirmation: a stranger's sign-up must not rename it.
		await holdPassword(event.cookies, id, { hash, name });
		if (id)
			auth.api
				.sendVerificationEmail({ body: { email, callbackURL } })
				.catch((e) => console.error('verification mail failed', e));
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
