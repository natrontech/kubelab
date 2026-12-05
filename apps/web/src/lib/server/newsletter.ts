// Newsletter with double opt-in. An address gets mail only after it confirmed;
// every mail links to an unsubscribe page and carries List-Unsubscribe with
// RFC 8058 one-click: the provider POSTs to the same signed URL (csrf.ts lets it in).
import { BETTER_AUTH_SECRET, ORIGIN } from '$app/env/private';
import { and, eq, gt, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { subscriber } from '#lib/server/db/schema.ts';
import { layout, mailError, send } from '#lib/server/email.ts';
import { signId, verifyId } from '#lib/server/token.ts';

const DAYS = 7;
const expiry = sql.raw(`interval '${DAYS} days'`);
// Each link signs its own purpose: a confirm link cannot unsubscribe and the other way round.
type Purpose = 'confirm' | 'unsubscribe';
export const idFrom = (purpose: Purpose, token: string) =>
	verifyId(BETTER_AUTH_SECRET, `newsletter-${purpose}`, token);
const link = (purpose: Purpose, id: string) =>
	`${ORIGIN}/newsletter/${purpose}?t=${signId(BETTER_AUTH_SECRET, `newsletter-${purpose}`, id)}`;

/**
 * Sends a confirmation unless the address is confirmed or got one in the last 10 minutes.
 * Not awaited by the caller: a known address must answer as fast as a new one.
 */
export async function subscribe(email: string) {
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
	const url = link('confirm', row.id);
	await send({
		to: email,
		subject: 'Confirm your KubeLab newsletter',
		text: `Confirm that you want the KubeLab newsletter: ${url}\n\nThe link works for ${DAYS} days. If you did not ask for it, ignore this mail and you get nothing.`,
		html: layout(
			'Confirm your newsletter',
			`Confirm that you want the KubeLab newsletter. The link works for ${DAYS} days. If you did not ask for it, ignore this mail and you get nothing.`,
			{ label: 'Confirm', url }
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
		html: layout(subject, body, undefined, url),
		headers: id
			? {
					'List-Unsubscribe': `<${url}>`,
					'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
				}
			: undefined
	});
}

let sending = false;

/**
 * Sends an issue to every confirmed address, one after the other. Null while another send runs.
 * ponytail: in the request, locked per process; a job queue once the list takes more than a minute.
 */
export async function sendToAll(subject: string, body: string) {
	if (sending) return null;
	sending = true;
	let sent = 0;
	try {
		for (const s of await confirmed())
			await sendIssue(s.email, s.id, subject, body)
				.then(() => sent++)
				.catch((e) => console.error('newsletter mail failed', mailError(e)));
	} finally {
		sending = false;
	}
	return sent;
}
