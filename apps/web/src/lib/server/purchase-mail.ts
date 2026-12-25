// The contract confirmation on a durable medium (Directive 2011/83/EU, Art. 8(7)): what the
// learner bought, the request to start at once, how to withdraw and the full terms, in the
// language they signed up in. Stripe's receipt carries the amount. Team buyers get none.
import { ORIGIN, SUPPORT_ADDRESS } from '$app/env/private';
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { event } from '#lib/server/db/schema.ts';
import { layout, mailError, mailMarkdown, send } from '#lib/server/email.ts';
import { stripe } from '#lib/server/billing.ts';
import { withdrawUntil } from '#lib/server/withdrawal.ts';
import { contractName } from '#lib/contract.ts';
import { hourPack, plans } from '#lib/plans.ts';
import { m } from '#lib/paraglide/messages.js';

const DAY = 86_400_000;

// The terms as they read when the mail goes out: the version the learner just accepted.
const terms = import.meta.glob(['/src/lib/legal/terms.md', '/src/lib/legal/de/terms.md'], {
	query: '?raw',
	import: 'default',
	eager: true
}) as Record<string, string>;

type Row = {
	purchase: string;
	kind: 'pro' | 'pass' | 'week' | 'hours';
	created_at: string | Date;
	id: string;
	name: string | null;
	email: string;
	locale: unknown;
};

const day = (d: Date, locale: 'en' | 'de') =>
	d.toLocaleDateString(locale === 'de' ? 'de-CH' : 'en-CH', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'Europe/Zurich'
	});

/** Builds and sends one confirmation. Exported for the test. */
export async function purchaseMail(r: Row) {
	const locale = r.locale === 'de' ? 'de' : 'en';
	const at = new Date(r.created_at);
	let english = r.kind === 'hours' ? `${hourPack.hours} lab hours` : plans[r.kind].name;
	if (r.kind === 'pro') {
		const s = await stripe().subscriptions.retrieve(r.purchase);
		english =
			s.items.data[0]?.price.recurring?.interval === 'year' ? 'Pro, yearly' : 'Pro, monthly';
	}
	const contract = contractName(r.kind, english, locale);
	const runs = {
		pro: () => m.mail_purchase_runs_pro({}, { locale }),
		pass: () => m.mail_purchase_runs_pass({ days: plans.pass.passDays ?? 90 }, { locale }),
		week: () =>
			m.mail_purchase_runs_week(
				{ days: plans.week.passDays ?? 7, hours: plans.week.hours },
				{ locale }
			),
		hours: () =>
			m.mail_purchase_runs_hours({ hours: hourPack.hours, days: hourPack.days }, { locale })
	}[r.kind]();
	const billing = `${ORIGIN}/app/settings/billing`;
	const termsUrl = `${ORIGIN}${locale === 'de' ? '/de' : ''}/legal/terms`;
	const subject = m.mail_purchase_subject({ contract }, { locale });
	const intro = `${r.name ? m.mail_withdraw_hello({ name: r.name }, { locale }) : m.mail_withdraw_hello_anon({}, { locale })}

${m.mail_purchase_intro({ contract, bought: day(at, locale) }, { locale })} ${runs}

${m.mail_purchase_start({}, { locale })}

${m.mail_purchase_withdraw(
	{
		until: day(new Date(withdrawUntil(at).getTime() - DAY), locale),
		url: billing,
		support: SUPPORT_ADDRESS
	},
	{ locale }
)}

${m.mail_purchase_terms({ url: termsUrl }, { locale })}`;
	const md = terms[
		locale === 'de' ? '/src/lib/legal/de/terms.md' : '/src/lib/legal/terms.md'
	].replaceAll('](/', `](${ORIGIN}/`);
	await send({
		to: r.email,
		replyTo: SUPPORT_ADDRESS,
		subject,
		text: `${intro}\n\n${md}`,
		html: layout(subject, intro, undefined, { locale, html: mailMarkdown(md) })
	});
}

/**
 * Sends the confirmation for each purchase of the last 3 days that has none. Called after
 * each Stripe event and by the mail job, which retries a failed send. The claim row and the
 * lock let only one caller send per purchase.
 */
export async function purchaseConfirmations(now = new Date()) {
	const rows = (await db.execute(sql`
		SELECT e.props->>'purchase' AS purchase, e.props->>'kind' AS kind, e.created_at,
			u.id, u.name, u.email, u.locale
		FROM event e JOIN "user" u ON u.id = e.user_id
		WHERE e.name = 'purchase'
		AND e.created_at > ${new Date(now.getTime() - 3 * DAY).toISOString()}
		AND NOT EXISTS (SELECT 1 FROM event s WHERE s.name = 'mail_purchase'
			AND s.props->>'purchase' = e.props->>'purchase')
		LIMIT 100`)) as unknown as Row[];
	let sent = 0;
	for (const r of rows) {
		const claimed = await db.transaction(async (tx) => {
			await tx.execute(
				sql`select pg_advisory_xact_lock(hashtext(${'purchase-mail:' + r.purchase}))`
			);
			const [done] = (await tx.execute(
				sql`SELECT 1 FROM event WHERE name = 'mail_purchase' AND props->>'purchase' = ${r.purchase} LIMIT 1`
			)) as unknown as unknown[];
			if (done) return null;
			const [c] = await tx
				.insert(event)
				.values({ name: 'mail_purchase', userId: r.id, props: { purchase: r.purchase } })
				.returning({ id: event.id });
			return c.id;
		});
		if (!claimed) continue;
		try {
			await purchaseMail(r);
			sent++;
		} catch (e) {
			// Released, so the next run tries again.
			await db.execute(sql`DELETE FROM event WHERE id = ${claimed}`);
			console.error('purchase mail failed', mailError(e));
		}
	}
	return sent;
}
