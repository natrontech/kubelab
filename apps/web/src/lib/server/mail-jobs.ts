// Lifecycle mail: welcome, streak and workshop reminders, and withdrawal receipts sent again.
// Every mail is logged as an event, so a run that repeats sends nothing twice.
// Preferences: Settings, Notifications, or the signed one-click link in each reminder.
import { NEWSLETTER_SECRET, ORIGIN } from '$app/env/private';
import { eq, inArray, sql } from 'drizzle-orm';
import { alone, db } from '#lib/server/db/index.ts';
import { user, userPref } from '#lib/server/db/schema.ts';
import { layout, mailError, send } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { forgetUnconfirmed } from '#lib/server/newsletter.ts';
import type { Receipt } from '#lib/server/withdrawal.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/paraglide/runtime.js';
import { signId, verifyId } from '#lib/server/token.ts';

const prefs = `${ORIGIN}/app/settings/notifications`;

// RFC 8058 one-click unsubscribe for the reminders, without a sign-in. The link signs the
// kind and the user id; the newsletter secret signs it under its own purpose.
export type Reminder = 'streak' | 'workshop';
const PURPOSE = 'mail-unsubscribe';
export const unsubscribeLink = (kind: Reminder, userId: string, locale: Locale) =>
	`${ORIGIN}${locale === 'de' ? '/de' : ''}/mail/unsubscribe?t=${signId(NEWSLETTER_SECRET, PURPOSE, `${kind}:${userId}`)}`;

/** The reminder and user a link stands for, or null. */
export function reminderFrom(token: string) {
	const id = verifyId(NEWSLETTER_SECRET, PURPOSE, token) ?? '';
	const [kind, userId] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)];
	return (kind === 'streak' || kind === 'workshop') && userId
		? { kind: kind as Reminder, userId }
		: null;
}

/** Turns one reminder off, as unticking it in Settings, Notifications does. */
export async function stopReminder(kind: Reminder, userId: string) {
	const set = kind === 'streak' ? { streakMail: false } : { workshopMail: false };
	const [u] = await db.select({ id: user.id }).from(user).where(eq(user.id, userId));
	if (!u) return; // A deleted account gets no more mail anyway.
	await db
		.insert(userPref)
		.values({ userId, ...set })
		.onConflictDoUpdate({ target: userPref.userId, set: { ...set, updatedAt: new Date() } });
}
/** The language the learner signed up in (user.locale, ADR 0013). */
const lang = (locale: unknown): Locale => (locale === 'de' ? 'de' : 'en');

async function mail(
	to: string,
	locale: Locale,
	subject: string,
	title: string,
	body: string,
	url: string,
	cta: string,
	unsubscribe?: string
) {
	await send({
		to,
		subject,
		text: `${body}\n\n${cta}: ${url}\n\n${m.mail_prefs({ url: prefs }, { locale })}${unsubscribe ? `\n${m.mail_unsubscribe({}, { locale })}: ${unsubscribe}` : ''}`,
		html: layout(
			title,
			body,
			{ label: cta, url },
			{ unsubscribe: unsubscribe ?? prefs, locale }
		),
		headers: unsubscribe
			? {
					'List-Unsubscribe': `<${unsubscribe}>`,
					'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
				}
			: undefined
	});
}

/** Once per account, after the email is confirmed (or a provider confirmed it). */
export function welcome(u: { id: string; email: string; locale?: unknown }) {
	const locale = lang(u.locale);
	mail(
		u.email,
		locale,
		m.mail_welcome_subject({}, { locale }),
		m.mail_welcome_title({}, { locale }),
		m.mail_welcome_body({}, { locale }),
		`${ORIGIN}/app`,
		m.mail_welcome_button({}, { locale })
	)
		.then(() => track('mail_welcome', u.id))
		.catch((e) => console.error('welcome mail failed', e));
}

type Row = Record<string, unknown>;

/** Mails each row. A failing row is logged and skipped; the next run tries it again. */
async function each(rows: Row[], what: string, mailOne: (r: Row) => Promise<unknown>) {
	let sent = 0;
	for (const r of rows) {
		try {
			await mailOne(r);
			sent++;
		} catch (e) {
			console.error(`${what} mail failed`, mailError(e));
		}
	}
	return sent;
}

/**
 * Learners with XP on each of their last two days and none today, after 17:00 their time,
 * and no reminder yet today. Days end at midnight in the learner's time zone, like the
 * streak itself (progress.ts).
 */
export async function streakReminders(now = new Date()) {
	const rows = (await db.execute(sql`
		SELECT a.id, a.email, a.locale, to_char(a.today, 'YYYY-MM-DD') AS today FROM (
			SELECT u.id, u.email, u.locale, l.tz, l.at, l.at::date AS today
			FROM "user" u
			LEFT JOIN user_pref p ON p.user_id = u.id
			-- A zone Postgres does not know would fail the query for everyone: count it as UTC.
			CROSS JOIN LATERAL (SELECT CASE WHEN p.timezone IN (SELECT name FROM pg_timezone_names)
				THEN p.timezone ELSE 'UTC' END AS tz) z
			CROSS JOIN LATERAL (SELECT z.tz, ${now.toISOString()}::timestamptz AT TIME ZONE z.tz AS at) l
			WHERE coalesce(p.streak_mail, true) AND NOT coalesce(u.banned, false)
		) a
		WHERE extract(hour FROM a.at) >= 17
		AND EXISTS (SELECT 1 FROM xp_event x WHERE x.user_id = a.id
			AND x.created_at >= (a.today - 1)::timestamp AT TIME ZONE a.tz
			AND x.created_at < a.today::timestamp AT TIME ZONE a.tz)
		AND EXISTS (SELECT 1 FROM xp_event x WHERE x.user_id = a.id
			AND x.created_at >= (a.today - 2)::timestamp AT TIME ZONE a.tz
			AND x.created_at < (a.today - 1)::timestamp AT TIME ZONE a.tz)
		AND NOT EXISTS (SELECT 1 FROM xp_event x WHERE x.user_id = a.id
			AND x.created_at >= a.today::timestamp AT TIME ZONE a.tz)
		AND NOT EXISTS (SELECT 1 FROM event e WHERE e.user_id = a.id AND e.name = 'mail_streak'
			AND e.props->>'day' = to_char(a.today, 'YYYY-MM-DD'))
		LIMIT 500`)) as unknown as Row[];
	return each(rows, 'streak', async (r) => {
		const locale = lang(r.locale);
		await mail(
			String(r.email),
			locale,
			m.mail_streak_subject({}, { locale }),
			m.mail_streak_title({}, { locale }),
			m.mail_streak_body({}, { locale }),
			`${ORIGIN}/app`,
			m.mail_streak_button({}, { locale }),
			unsubscribeLink('streak', String(r.id), locale)
		);
		await track('mail_streak', String(r.id), { day: String(r.today) });
	});
}

/**
 * Withdrawal receipts whose first send failed. Withdrawals from before the receipt was
 * stored (no contract in props) are skipped; after 7 days a refused address stops trying.
 */
export async function withdrawalReceipts(now = new Date()) {
	const rows = (await db.execute(sql`
		SELECT e.props, e.created_at, u.id, u.name, u.email, u.locale FROM event e
		JOIN "user" u ON u.id = e.user_id
		WHERE e.name = 'withdraw' AND e.props ? 'contract'
		-- Younger ones may still be on their first send.
		AND e.created_at < ${new Date(now.getTime() - 5 * 60_000).toISOString()}
		AND e.created_at > ${new Date(now.getTime() - 7 * 86400_000).toISOString()}
		AND NOT EXISTS (SELECT 1 FROM event m WHERE m.name = 'mail_withdraw'
			AND m.user_id = e.user_id AND m.props->>'purchase' = e.props->>'purchase')
		LIMIT 100`)) as unknown as Row[];
	// Loaded here: a static import closes auth.ts → mail-jobs → withdrawal → billing → auth.ts,
	// and the production build then runs tsyringe before its reflect-metadata polyfill.
	const { withdrawalMail } = await import('#lib/server/withdrawal.ts');
	return each(rows, 'withdrawal', (r) =>
		withdrawalMail(
			{
				id: String(r.id),
				name: String(r.name ?? ''),
				email: String(r.email),
				locale: r.locale
			},
			{ ...(r.props as Omit<Receipt, 'at'>), at: new Date(String(r.created_at)) }
		)
	);
}

/** A workshop start in the participant's language and time zone. */
const startIn = (locale: Locale, tz: string, at: Date) =>
	new Intl.DateTimeFormat(locale === 'de' ? 'de-CH' : 'en-GB', {
		dateStyle: 'full',
		timeStyle: 'short',
		timeZone: tz
	}).format(at);

/** Participants of a workshop canceled before its start, who would otherwise find out on the day. */
export async function workshopCanceled(w: { title: string; startsAt: Date }, userIds: string[]) {
	if (!userIds.length) return 0;
	const rows = await db
		.select({
			email: user.email,
			locale: user.locale,
			banned: user.banned,
			tz: userPref.timezone
		})
		.from(user)
		.leftJoin(userPref, eq(userPref.userId, user.id))
		.where(inArray(user.id, userIds));
	const title = w.title;
	return each(
		rows.filter((r) => !r.banned),
		'workshop canceled',
		(r) => {
			const locale = lang(r.locale);
			const tz = String(r.tz ?? 'UTC');
			return mail(
				String(r.email),
				locale,
				m.mail_workshop_canceled_subject({ title }, { locale }),
				m.mail_workshop_canceled_title({ title }, { locale }),
				m.mail_workshop_canceled_body(
					{ when: startIn(locale, tz, w.startsAt), tz: tz.replace(/_/g, ' ') },
					{ locale }
				),
				`${ORIGIN}/app`,
				m.mail_workshop_canceled_button({}, { locale })
			);
		}
	);
}

/** Participants of workshops that start within a day, once per workshop. */
export async function workshopReminders(now = new Date()) {
	const from = now.toISOString();
	const soon = new Date(now.getTime() + 24 * 3600_000).toISOString();
	const rows = (await db.execute(sql`
		SELECT u.id, u.email, u.locale, w.id AS workshop, w.title, w.code, w.starts_at, coalesce(p.timezone, 'UTC') AS tz
		FROM workshop w
		JOIN workshop_member m ON m.workshop_id = w.id AND m.role = 'learner'
		JOIN "user" u ON u.id = m.user_id
		LEFT JOIN user_pref p ON p.user_id = u.id
		WHERE w.ended_at IS NULL AND w.starts_at > ${from} AND w.starts_at <= ${soon}
		AND coalesce(p.workshop_mail, true) AND NOT coalesce(u.banned, false)
		AND NOT EXISTS (SELECT 1 FROM event e WHERE e.user_id = u.id AND e.name = 'mail_workshop'
			AND e.props->>'workshop' = w.id::text)
		LIMIT 1000`)) as unknown as Row[];
	return each(rows, 'workshop', async (r) => {
		const locale = lang(r.locale);
		const when = startIn(locale, String(r.tz), new Date(String(r.starts_at)));
		const title = String(r.title);
		await mail(
			String(r.email),
			locale,
			m.mail_workshop_subject({ title }, { locale }),
			m.mail_workshop_title({ title }, { locale }),
			m.mail_workshop_body({ when, tz: String(r.tz).replace(/_/g, ' ') }, { locale }),
			`${ORIGIN}/join/${r.code}`,
			m.mail_workshop_button({}, { locale }),
			unsubscribeLink('workshop', String(r.id), locale)
		);
		await track('mail_workshop', String(r.id), { workshop: String(r.workshop) });
	});
}

let timer: ReturnType<typeof setInterval> | undefined;
/** Runs the reminder jobs every 15 minutes in this process. */
export function startMailJobs() {
	if (timer) return;
	const run = () =>
		// allSettled: the lock must hold until every job is done, also when one fails.
		alone('mail', () =>
			Promise.allSettled([
				streakReminders(),
				workshopReminders(),
				withdrawalReceipts(),
				// Loaded here for the same import cycle as withdrawalReceipts.
				import('#lib/server/purchase-mail.ts').then((x) => x.purchaseConfirmations()),
				forgetUnconfirmed(),
				import('#lib/server/support.ts').then((x) => x.mailUnread())
			])
		)
			.then((r) => {
				if (!r) return;
				for (const x of r)
					if (x.status === 'rejected') console.error('mail job failed', x.reason);
				const [s, w, d, p, , h] = r.map((x) =>
					x.status === 'fulfilled' ? Number(x.value) || 0 : 0
				);
				if (s || w || d || p || h)
					console.info(
						`mail jobs sent ${s} streak, ${w} workshop, ${d} withdrawal, ${p} purchase, ${h} support`
					);
			})
			.catch((e) => console.error('mail jobs failed', e));
	timer = setInterval(run, 15 * 60_000);
	setTimeout(run, 30_000);
}
