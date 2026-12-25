import { dev } from '$app/env';
import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { hasEnded, workshopByCode } from '#lib/server/workshop.ts';
import { isCode } from '#lib/workshop.ts';
import { captchaEnabled, captchaPassed } from '#lib/server/altcha.ts';
import { isDisposable } from '#lib/server/disposable.ts';
import { safeNext, withNext } from '#lib/next.ts';
import { mark } from '#lib/goals.ts';
import { client, inbox, wait as limited } from '#lib/server/limit.ts';
import { REF_COOKIE } from '#lib/server/referral.ts';
import { href } from '#lib/i18n.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';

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
		const values = { name, email };
		if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
			return fail(400, { ...values, error: m.signup_err_contact() });
		if (!f.get('terms')) return fail(400, { ...values, error: m.signup_err_terms() });
		if (isDisposable(email)) return fail(400, { ...values, error: m.signup_err_disposable() });
		if (!(await captchaPassed(f)))
			return fail(400, { ...values, error: m.signup_err_captcha() });
		const next = safeNext(event.url.searchParams.get('next'));
		// Dev and e2e sign up from one address many times an hour. A class behind one NAT
		// signs up together for its workshop, so a live join code lifts the network's cap.
		const code = /^\/join\/([\w-]+)$/.exec(next)?.[1] ?? '';
		const w = isCode(code) ? await workshopByCode(code) : null;
		const wait = dev
			? 0
			: limited(`signup:${client(event)}`, w && !hasEnded(w) ? 30 : 5) ||
				limited(`signup:${inbox(email)}`, 3);
		if (wait) return fail(429, { ...values, error: m.signup_err_limit({ minutes: wait }) });
		// A plan picked on /pricing survives sign-up: the verification link opens its review page.
		const plan = event.url.searchParams.get('plan') ?? '';
		const target = /^(pro-(month|year)|pass|week|team)$/.test(plan)
			? `/app/checkout?plan=${plan.replace('-', '&interval=')}`
			: next;
		const callbackURL = mark(target, 'welcome', 'email');
		// A confirmed address gets no mail. The answer must not tell it apart, so the mail is
		// not awaited.
		const ctx = await auth.$context;
		const [known] = await db
			.select({ id: user.id, verified: user.emailVerified })
			.from(user)
			.where(eq(user.email, email));
		let id = known && !known.verified ? known.id : undefined;
		if (!known)
			// A parallel sign-up may create the address first: then this one is the known case.
			id = (
				await ctx.internalAdapter
					.createUser({ name, email, emailVerified: false }, { method: 'email' })
					.catch((e) => {
						if (!duplicate(e)) throw e;
					})
			)?.id;
		// Mails go out in the language of the latest sign-up page (ADR 0013), this one first.
		// null is English. The latest name counts too: the owner sees it after confirming and
		// can change it. Not awaited either, so this path takes no longer than the others.
		const locale = getLocale() === 'de' ? 'de' : null;
		if (id)
			db.update(user)
				.set({ locale, name })
				.where(eq(user.id, id))
				.then(() => auth.api.sendVerificationEmail({ body: { email, callbackURL } }))
				.catch((e) => console.error('verification mail failed', e));
		// The address goes in a short-lived cookie, never in the URL.
		const check = href('/check-email');
		event.cookies.set('kl_check', email, {
			path: check,
			httpOnly: true,
			sameSite: 'lax',
			maxAge: 600
		});
		redirect(303, withNext(check, target));
	}
};
