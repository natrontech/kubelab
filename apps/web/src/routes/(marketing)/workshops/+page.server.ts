import { dev } from '$app/env';
import { fail } from '@sveltejs/kit';
import { captchaEnabled, captchaPassed } from '#lib/server/altcha.ts';
import { db } from '#lib/server/db/index.ts';
import { supportMessage } from '#lib/server/db/schema.ts';
import { isAddress, layout, mailError, send } from '#lib/server/email.ts';
import { client, DAY, wait } from '#lib/server/limit.ts';
import { pricing } from '#lib/server/marketing.ts';
import { plans } from '#lib/plans.ts';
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
// rendered as text (admin/support). The confirmation mail repeats none of it, so
// the form cannot send someone else's words to an address of the sender's choice.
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
			return fail(400, { ...values, error: 'Enter your name and a valid email.' });
		if (!values.size || !values.format || !values.place)
			return fail(400, { ...values, error: 'Pick a team size, a format and a place.' });
		if (!(await captchaPassed(f)))
			return fail(400, {
				...values,
				error: 'The spam check did not pass. Wait a second and try again.'
			});
		// Per network, per recipient and in all: the confirmation goes to a typed address.
		const minutes = dev
			? 0
			: wait(`workshop:${client(event)}`, 3) ||
				wait(`workshop-to:${values.email}`, 2, DAY) ||
				wait('workshop', 30);
		if (minutes)
			return fail(429, {
				...values,
				error: `Too many requests from your network. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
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
		// The request is stored: a failed confirmation mail must not ask the sender to repeat it.
		await send({
			to: values.email,
			subject: 'We got your KubeLab workshop request',
			text: 'Thanks for your workshop request. We reply by email with dates and an offer.\n\nIf you did not send this request, ignore this mail.',
			html: layout(
				'We got your workshop request',
				'Thanks for your request. We reply by email with dates and an offer. If you did not send this request, ignore this mail.'
			)
		}).catch((e) => console.error('workshop confirmation mail failed', mailError(e)));
		return { sent: true };
	}
};
