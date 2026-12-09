import { SUPPORT_ADDRESS } from '$app/env/private';
import { and, eq, ne } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { session } from '#lib/server/db/auth.schema.ts';
import { layout, mailError, send } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { m } from '#lib/paraglide/messages.js';

type Changed = { id: string; email: string; locale?: unknown };

/**
 * The account moved from `from` to `u.email` (auth.ts). The old mailbox was the root of the
 * account (ADR 0011): sessions besides `keep` end, and the old address learns of it, as that
 * mail is all a learner whose session was stolen gets. Stripe mails the new address from now on.
 */
export async function emailChanged(u: Changed, from: string, keep: string) {
	// First: a failure below must not keep the owner from learning of it. The old inbox may
	// belong to someone else by now, a former employer say: it learns nothing of the new one.
	const locale = u.locale === 'de' ? 'de' : 'en';
	const body = m.mail_email_changed_body({ id: u.id }, { locale });
	await send({
		to: from,
		subject: m.mail_email_changed_subject({}, { locale }),
		text: body,
		html: layout(m.mail_email_changed_title({}, { locale }), body, undefined, { locale }),
		replyTo: SUPPORT_ADDRESS
	}).catch((e) => console.error('email change notice failed', mailError(e)));
	await db.delete(session).where(and(eq(session.userId, u.id), ne(session.id, keep)));
	await track('email_changed', u.id);
	// The address is changed by now: a Stripe failure is logged, never thrown.
	try {
		// billing.ts imports auth.ts, which calls this.
		const { customerOf, stripe } = await import('#lib/server/billing.ts');
		// An abandoned checkout leaves a customer that only its metadata finds (customerFor).
		const customer =
			(await customerOf(u.id)) ??
			(await stripe().customers.search({ query: `metadata['user_id']:'${u.id}'` })).data[0]
				?.id;
		if (customer) await stripe().customers.update(customer, { email: u.email });
	} catch (e) {
		console.error('stripe email update failed', (e as { code?: string }).code ?? 'unknown');
	}
}
