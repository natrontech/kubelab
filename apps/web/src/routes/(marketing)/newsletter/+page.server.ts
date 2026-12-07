import { dev } from '$app/env';
import { fail } from '@sveltejs/kit';
import { captchaEnabled, captchaPassed } from '#lib/server/altcha.ts';
import { isAddress, mailError } from '#lib/server/email.ts';
import { client, DAY, inbox, wait } from '#lib/server/limit.ts';
import { subscribe } from '#lib/server/newsletter.ts';

export const load = () => ({ captcha: captchaEnabled });

// The forms in the footer and on the landing page post here too.
export const actions = {
	default: async (event) => {
		const f = await event.request.formData();
		const email = String(f.get('email') ?? '')
			.trim()
			.toLowerCase();
		// code lets the form show the message in the page's language.
		if (!isAddress(email))
			return fail(400, { email, code: 'email', error: 'Enter a valid email.' });
		if (!(await captchaPassed(f)))
			return fail(400, {
				email,
				code: 'captcha',
				error: 'The spam check did not pass. Wait a second and try again.'
			});
		const minutes = dev ? 0 : wait(`newsletter:${client(event)}`, 5) || wait('newsletter', 100);
		if (minutes)
			return fail(429, {
				email,
				code: 'busy',
				error: `Too many sign-ups right now. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
			});
		// Same answer for every address, so the form tells nobody who is subscribed.
		if (dev || !wait(`newsletter-to:${inbox(email)}`, 3, DAY))
			void subscribe(email, f.get('locale') === 'de' ? 'de' : 'en').catch((e) =>
				console.error('newsletter confirmation failed', mailError(e))
			);
		return { sent: true };
	}
};
