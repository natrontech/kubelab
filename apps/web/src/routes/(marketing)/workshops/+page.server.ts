import { dev } from '$app/env';
import { fail } from '@sveltejs/kit';
import { ADMIN_EMAILS, ORIGIN } from '$app/env/private';
import { captchaEnabled, captchaPassed } from '#lib/server/altcha.ts';
import { db } from '#lib/server/db/index.ts';
import { supportMessage } from '#lib/server/db/schema.ts';
import { isAddress, mailError, send } from '#lib/server/email.ts';
import { client, wait } from '#lib/server/limit.ts';
import { pricing } from '#lib/server/marketing.ts';
import { plans } from '#lib/plans.ts';
import { m } from '#lib/paraglide/messages.js';
import { formats, places, sizes } from './options.ts';

export const load = () => {
	const p = pricing().workshop;
	return {
		price: p?.once ? { amount: p.once, currency: p.currency } : null,
		hours: plans.workshop.hours,
		captcha: captchaEnabled
	};
};

const field = (f: FormData, k: string, max: number) =>
	String(f.get(k) ?? '')
		.trim()
		.slice(0, max);
const pick = (f: FormData, k: string, allowed: readonly string[]) => {
	const v = String(f.get(k) ?? '');
	return allowed.includes(v) ? v : '';
};

// A public form: the text is untrusted. It is stored as plain text and only ever
// rendered as text (admin/support). The only mail goes to the admins (alert below),
// so nobody can use the form to mail an address of their choice.
export const actions = {
	default: async (event) => {
		const f = await event.request.formData();
		const values = {
			name: field(f, 'name', 100),
			email: field(f, 'email', 254).toLowerCase(),
			company: field(f, 'company', 150),
			size: pick(f, 'size', sizes),
			format: pick(f, 'format', formats),
			place: pick(f, 'place', places),
			dates: field(f, 'dates', 200),
			message: field(f, 'message', 4000)
		};
		if (!values.name || !isAddress(values.email))
			return fail(400, { ...values, error: m.workshops_error_contact() });
		if (!values.size || !values.format || !values.place)
			return fail(400, { ...values, error: m.workshops_error_choices() });
		if (!(await captchaPassed(f)))
			return fail(400, {
				...values,
				error: m.workshops_error_captcha()
			});
		const minutes = dev ? 0 : wait(`workshop:${client(event)}`, 3);
		if (minutes)
			return fail(429, {
				...values,
				error: m.workshops_error_limit({ minutes })
			});

		await db.insert(supportMessage).values({
			fromAddress: values.email,
			subject: `Workshop request: ${values.company || values.name}`.slice(0, 300),
			text: [
				`Name: ${values.name}`,
				`Email: ${values.email}`,
				`Company: ${values.company || '-'}`,
				`Team size: ${values.size}`,
				`Format: ${values.format}`,
				`Place: ${values.place}`,
				`Dates: ${values.dates || '-'}`,
				'',
				values.message || '(no message)'
			].join('\n'),
			userId: event.locals.user?.id ?? null
		});
		// Alert the admins, not the support address: mail to it comes back in as a second
		// support message. Only the fixed choices go out, never the requester's own text.
		// At most 20 alerts an hour in all: a flood must not use up the mail quota that
		// sign-up and password mail need. Every request still lands in /admin/support.
		if (!dev && wait('workshop-alert', 20)) return { sent: true };
		for (const to of ADMIN_EMAILS)
			void send({
				to,
				subject: `Workshop request: ${values.format}, ${values.size}, ${values.place}`,
				text: `A new workshop request is waiting in ${ORIGIN}/admin/support`
			}).catch((e) => console.error('workshop alert failed', mailError(e)));
		return { sent: true };
	}
};
