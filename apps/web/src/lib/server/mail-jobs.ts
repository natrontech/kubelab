// Lifecycle mail: welcome, streak and workshop reminders. Every mail is logged as an
// event, so a run that repeats sends nothing twice. Preferences: Settings, Notifications.
import { ORIGIN } from '$app/env/private';
import { sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { layout, send } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { forgetUnconfirmed } from '#lib/server/newsletter.ts';

const prefs = `${ORIGIN}/app/settings/notifications`;
const footer = `\n\nChange which mails you get: ${prefs}`;

async function mail(
	to: string,
	subject: string,
	title: string,
	body: string,
	url: string,
	cta: string
) {
	await send({
		to,
		subject,
		text: `${body}\n\n${cta}: ${url}${footer}`,
		html: layout(title, `${body} Change which mails you get in Settings, Notifications.`, {
			label: cta,
			url
		})
	});
}

/** Once per account, after the email is confirmed (or a provider confirmed it). */
export function welcome(u: { id: string; email: string }) {
	mail(
		u.email,
		'Welcome to KubeLab',
		'Your first lab is one click away',
		'Pick a course and start the first exercise. A real machine boots in seconds, you work in the browser terminal, and Check tells you what is still missing.',
		`${ORIGIN}/app`,
		'Start learning'
	)
		.then(() => track('mail_welcome', u.id))
		.catch((e) => console.error('welcome mail failed', e));
}

// ISO strings: postgres-js does not bind Date objects inside raw sql.
const day = (d: Date, offset = 0) =>
	new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + offset)).toISOString();

type Row = Record<string, unknown>;

/** Learners with XP yesterday and the day before, none today (UTC), and no reminder yet. */
export async function streakReminders(now = new Date()) {
	if (now.getUTCHours() < 17) return 0; // evening in Europe, hours left before midnight UTC
	const [today, y, y2] = [day(now), day(now, -1), day(now, -2)];
	const rows = (await db.execute(sql`
		SELECT u.id, u.email FROM "user" u
		LEFT JOIN user_pref p ON p.user_id = u.id
		WHERE coalesce(p.streak_mail, true) AND NOT coalesce(u.banned, false)
		AND EXISTS (SELECT 1 FROM xp_event x WHERE x.user_id = u.id AND x.created_at >= ${y} AND x.created_at < ${today})
		AND EXISTS (SELECT 1 FROM xp_event x WHERE x.user_id = u.id AND x.created_at >= ${y2} AND x.created_at < ${y})
		AND NOT EXISTS (SELECT 1 FROM xp_event x WHERE x.user_id = u.id AND x.created_at >= ${today})
		AND NOT EXISTS (SELECT 1 FROM event e WHERE e.user_id = u.id AND e.name = 'mail_streak'
			AND e.props->>'day' = ${today.slice(0, 10)})
		LIMIT 500`)) as unknown as Row[];
	for (const r of rows) {
		await mail(
			String(r.email),
			'Your KubeLab streak ends tonight',
			'Keep your streak',
			'You learned on each of the last days. One exercise before midnight UTC keeps the streak going.',
			`${ORIGIN}/app`,
			'Continue'
		);
		await track('mail_streak', String(r.id), { day: today.slice(0, 10) });
	}
	return rows.length;
}

/** Participants of workshops that start within a day, once per workshop. */
export async function workshopReminders(now = new Date()) {
	const from = now.toISOString();
	const soon = new Date(now.getTime() + 24 * 3600_000).toISOString();
	const rows = (await db.execute(sql`
		SELECT u.id, u.email, w.id AS workshop, w.title, w.code, w.starts_at, coalesce(p.timezone, 'UTC') AS tz
		FROM workshop w
		JOIN workshop_member m ON m.workshop_id = w.id AND m.role = 'learner'
		JOIN "user" u ON u.id = m.user_id
		LEFT JOIN user_pref p ON p.user_id = u.id
		WHERE w.ended_at IS NULL AND w.starts_at > ${from} AND w.starts_at <= ${soon}
		AND coalesce(p.workshop_mail, true) AND NOT coalesce(u.banned, false)
		AND NOT EXISTS (SELECT 1 FROM event e WHERE e.user_id = u.id AND e.name = 'mail_workshop'
			AND e.props->>'workshop' = w.id::text)
		LIMIT 1000`)) as unknown as Row[];
	for (const r of rows) {
		const when = new Intl.DateTimeFormat('en-GB', {
			dateStyle: 'full',
			timeStyle: 'short',
			timeZone: String(r.tz)
		}).format(new Date(String(r.starts_at)));
		await mail(
			String(r.email),
			`Reminder: ${r.title} starts soon`,
			`${r.title} starts soon`,
			`Your workshop starts on ${when} (${r.tz}). Open KubeLab a few minutes early; your lab is ready when you join.`,
			`${ORIGIN}/join/${r.code}`,
			'Open the workshop'
		);
		await track('mail_workshop', String(r.id), { workshop: String(r.workshop) });
	}
	return rows.length;
}

let timer: ReturnType<typeof setInterval> | undefined;
/** Runs the reminder jobs every 15 minutes in this process. */
export function startMailJobs() {
	// ponytail: in-process timer for one web replica; a second replica would race the dedupe.
	if (timer) return;
	const run = () =>
		Promise.all([streakReminders(), workshopReminders(), forgetUnconfirmed()])
			.then(([s, w]) => (s || w) && console.info(`mail jobs sent ${s} streak, ${w} workshop`))
			.catch((e) => console.error('mail jobs failed', e));
	timer = setInterval(run, 15 * 60_000);
	setTimeout(run, 30_000);
}
