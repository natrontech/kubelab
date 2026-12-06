import { dev } from '$app/env';
import { fail } from '@sveltejs/kit';
import { SUPPORT_ADDRESS } from '$app/env/private';
import { captchaEnabled, captchaPassed } from '#lib/server/altcha.ts';
import { cancel, contracts } from '#lib/server/cancel.ts';
import { isAddress } from '#lib/server/email.ts';
import { DAY, client, inbox, wait } from '#lib/server/limit.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { m } from '#lib/paraglide/messages.js';

export const load = async ({ locals }) => {
	const u = locals.user;
	return {
		me: u ? { name: u.name, email: u.email } : null,
		captcha: !u && captchaEnabled,
		contracts: u ? await contracts(u.id) : []
	};
};

const field = (f: FormData, k: string, max: number) =>
	String(f.get(k) ?? '')
		.trim()
		.slice(0, max);

// A public form: the text is untrusted, stored as plain text and mailed only escaped. The
// confirmation goes to the address given, as §312k BGB wants, so the limits keep the form
// from mailing one inbox over and over.
export const actions = {
	default: async (event) => {
		const u = event.locals.user;
		const f = await event.request.formData();
		const choice = field(f, 'contract', 100);
		const values = {
			name: field(f, 'name', 100),
			email: u ? u.email : field(f, 'email', 254).toLowerCase(),
			contract: u && choice !== 'other' ? choice : '',
			other: field(f, 'other', 500),
			type:
				f.get('type') === 'extraordinary'
					? ('extraordinary' as const)
					: ('ordinary' as const),
			reason: field(f, 'reason', 2000),
			when: f.get('when') === 'date' ? 'date' : 'asap',
			date: field(f, 'date', 10)
		};
		const failed = (error: string, status = 400) => fail(status, { ...values, error });
		if (!values.name || !isAddress(values.email)) return failed(m.cancel_error_contact());
		if (!values.contract && !values.other) return failed(m.cancel_error_contract());
		if (values.type === 'extraordinary' && !values.reason)
			return failed(m.cancel_error_reason());
		const date = values.when === 'date' ? new Date(`${values.date}T00:00:00Z`) : null;
		if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(values.date) || Number.isNaN(+date)))
			return failed(m.cancel_error_date());
		// Proof of work, no account: signed out, the form mails text a stranger wrote.
		if (!u && !(await captchaPassed(f))) return failed(m.workshops_error_captcha());
		const minutes = dev
			? 0
			: u
				? wait(`cancel:${u.id}`, 10)
				: wait(`cancel:${client(event)}`, 5) ||
					wait(`cancel-to:${inbox(values.email)}`, 3, DAY);
		if (minutes)
			return failed(m.cancel_error_limit({ minutes, support: SUPPORT_ADDRESS }), 429);

		// Over 50 signed-out mails an hour, the cancellation still counts and support mails the
		// confirmation: an attacker with many /64s cannot use the form as a mail relay.
		const mail = Boolean(u) || dev || !wait('cancel-mail', 50);
		// The confirmation speaks the page's language: the one the cancellation was written in.
		const receipt = await cancel(
			u ? { id: u.id } : null,
			{ ...values, date },
			getLocale(),
			mail
		);
		return { receipt, email: values.email, mailed: mail };
	}
};
