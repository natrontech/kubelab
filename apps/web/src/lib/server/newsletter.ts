// Newsletter with double opt-in. An address gets mail only after it confirmed;
// every mail links to an unsubscribe page and carries List-Unsubscribe with
// RFC 8058 one-click: the provider POSTs to the same signed URL (csrf.ts lets it in).
import { createHash } from 'node:crypto';
import { NEWSLETTER_SECRET, ORIGIN } from '$app/env/private';
import { and, desc, eq, gt, isNotNull, isNull, lt, lte, notExists, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { newsletterDelivery, newsletterIssue, subscriber } from '#lib/server/db/schema.ts';
import { layout, mailError, send } from '#lib/server/email.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/paraglide/runtime.js';
import { signId, verifyId } from '#lib/server/token.ts';

const DAYS = 7;
const expiry = sql.raw(`interval '${DAYS} days'`);
// Each link signs its own purpose: a confirm link cannot unsubscribe and the other way round.
type Purpose = 'confirm' | 'unsubscribe';
export const idFrom = (purpose: Purpose, token: string) =>
	verifyId(NEWSLETTER_SECRET, `newsletter-${purpose}`, token);
const link = (purpose: Purpose, id: string, locale: Locale = 'en') =>
	`${ORIGIN}${locale === 'de' ? '/de' : ''}/newsletter/${purpose}?t=${signId(NEWSLETTER_SECRET, `newsletter-${purpose}`, id)}`;

/**
 * Sends a confirmation unless the address is confirmed or got one in the last 10 minutes.
 * Not awaited by the caller: a known address must answer as fast as a new one.
 * The mail and its page speak the language of the page the form was on.
 */
export async function subscribe(email: string, locale: Locale = 'en') {
	const [row] = await db
		.insert(subscriber)
		.values({ email })
		.onConflictDoUpdate({
			target: subscriber.email,
			set: { createdAt: sql`now()` },
			setWhere: sql`${subscriber.confirmedAt} IS NULL AND ${subscriber.createdAt} < now() - interval '10 minutes'`
		})
		.returning({ id: subscriber.id });
	if (!row) return;
	const url = link('confirm', row.id, locale);
	const days = String(DAYS);
	await send({
		to: email,
		subject: m.newsletter_mail_subject({}, { locale }),
		text: m.newsletter_mail_text({ url, days }, { locale }),
		html: layout(
			m.newsletter_confirm_title({}, { locale }),
			m.newsletter_mail_body({ days }, { locale }),
			{ label: m.newsletter_confirm_button({}, { locale }), url },
			{ locale }
		)
	});
}

/** True when the link confirmed the address now or earlier. */
export async function confirm(id: string) {
	const [row] = await db
		.update(subscriber)
		.set({ confirmedAt: sql`coalesce(${subscriber.confirmedAt}, now())` })
		.where(and(eq(subscriber.id, id), gt(subscriber.createdAt, sql`now() - ${expiry}`)))
		.returning({ id: subscriber.id });
	if (row) return true;
	const [done] = await db
		.select({ id: subscriber.id })
		.from(subscriber)
		.where(and(eq(subscriber.id, id), isNotNull(subscriber.confirmedAt)));
	return Boolean(done);
}

export const unsubscribe = (id: string) => db.delete(subscriber).where(eq(subscriber.id, id));

/** Unconfirmed addresses older than the link. Runs with the mail jobs. */
export const forgetUnconfirmed = () =>
	db
		.delete(subscriber)
		.where(
			and(isNull(subscriber.confirmedAt), lt(subscriber.createdAt, sql`now() - ${expiry}`))
		);

export const confirmed = () =>
	db
		.select({ id: subscriber.id, email: subscriber.email, confirmedAt: subscriber.confirmedAt })
		.from(subscriber)
		.where(isNotNull(subscriber.confirmedAt))
		.orderBy(subscriber.confirmedAt);

export async function counts() {
	const [r] = await db
		.select({
			confirmed: sql<number>`count(*) FILTER (WHERE ${subscriber.confirmedAt} IS NOT NULL)::int`,
			pending: sql<number>`count(*) FILTER (WHERE ${subscriber.confirmedAt} IS NULL)::int`
		})
		.from(subscriber);
	return r;
}

/** One issue to one subscriber. `id` null sends a preview without a working unsubscribe link. */
export function sendIssue(to: string, id: string | null, subject: string, body: string) {
	const url = id ? link('unsubscribe', id) : `${ORIGIN}/newsletter/unsubscribe`;
	return send({
		to,
		subject,
		text: `${body}\n\n--\nYou get this because you subscribed to the KubeLab newsletter.\nUnsubscribe: ${url}`,
		html: layout(subject, body, undefined, { unsubscribe: url }),
		headers: id
			? {
					'List-Unsubscribe': `<${url}>`,
					'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
				}
			: undefined
	});
}

/**
 * Sends an issue to every address confirmed before the issue was first sent, one after the other.
 * The same subject and text again resume the issue: it goes only to addresses without a delivery
 * row, which covers failed mails and an interrupted send. Two sends at once split the list.
 * ponytail: in the request; a job queue once the list takes more than a minute. A crash between
 * claim and send loses that one mail rather than sending it twice.
 */
/** One key per text: it names the issue and proves the admin tested this text. */
export const issueKey = (subject: string, body: string) =>
	createHash('sha256').update(`${subject}\n${body}`).digest('hex');

export async function sendToAll(subject: string, body: string) {
	const key = issueKey(subject, body);
	await db.insert(newsletterIssue).values({ key, subject, body }).onConflictDoNothing();
	const [issue] = await db
		.select({ id: newsletterIssue.id, createdAt: newsletterIssue.createdAt })
		.from(newsletterIssue)
		.where(eq(newsletterIssue.key, key));
	const mine = (id: string) =>
		and(eq(newsletterDelivery.issueId, issue.id), eq(newsletterDelivery.subscriberId, id));
	const todo = await db
		.select({ id: subscriber.id, email: subscriber.email })
		.from(subscriber)
		.where(
			and(
				lte(subscriber.confirmedAt, issue.createdAt),
				notExists(
					db
						.select()
						.from(newsletterDelivery)
						.where(
							and(
								eq(newsletterDelivery.issueId, issue.id),
								eq(newsletterDelivery.subscriberId, subscriber.id)
							)
						)
				)
			)
		)
		.orderBy(subscriber.confirmedAt);
	let sent = 0;
	let failed = 0;
	for (const s of todo) {
		try {
			const [claimed] = await db
				.insert(newsletterDelivery)
				.values({ issueId: issue.id, subscriberId: s.id })
				.onConflictDoNothing()
				.returning({ id: newsletterDelivery.subscriberId });
			if (!claimed) continue;
			await sendIssue(s.email, s.id, subject, body);
			sent++;
		} catch (e) {
			failed++;
			console.error('newsletter mail failed', mailError(e));
			await db.delete(newsletterDelivery).where(mine(s.id));
		}
	}
	return { sent, failed };
}

/** The last issues, newest first, with how many subscribers got each. */
export const issues = () =>
	db
		.select({
			subject: newsletterIssue.subject,
			createdAt: newsletterIssue.createdAt,
			sent: sql<number>`count(${newsletterDelivery.subscriberId})::int`
		})
		.from(newsletterIssue)
		.leftJoin(newsletterDelivery, eq(newsletterDelivery.issueId, newsletterIssue.id))
		.groupBy(newsletterIssue.id)
		.orderBy(desc(newsletterIssue.createdAt))
		.limit(10);
