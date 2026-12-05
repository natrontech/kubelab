// Account deletion, by the learner in Settings or by the retention job after 24
// months without activity (privacy policy, "How long").
import { ORIGIN } from '$app/env/private';
import { eq, sql } from 'drizzle-orm';
import { auth } from '#lib/server/auth.ts';
import { BillingError, cancelForDeletion } from '#lib/server/billing.ts';
import { db } from '#lib/server/db/index.ts';
import { event, setting, supportMessage } from '#lib/server/db/schema.ts';
import { layout, send } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { bonusPrefix } from '#lib/server/lab.ts';
import { DAY, INACTIVE_DAYS, NOTICE_DAYS, retention } from '#lib/server/retention.ts';

/** Deletes the user and their data. Billing must be settled first (cancelForDeletion). */
export async function purgeAccount(userId: string) {
	// Events have no foreign key: keep the counts, drop the link to the person.
	await db.update(event).set({ userId: null }).where(eq(event.userId, userId));
	await db.delete(supportMessage).where(eq(supportMessage.userId, userId));
	// Better Auth's own delete endpoint is off; the internal adapter deletes the
	// user, sessions and accounts. Our tables cascade on user_id.
	await (await auth.$context).internalAdapter.deleteUser(userId);
	// Lab hours an admin added are keyed by user id, without a foreign key.
	await db.delete(setting).where(sql`starts_with(${setting.key}, ${bonusPrefix(userId)})`);
}

const RUNNING = sql`('active', 'trialing', 'past_due', 'unpaid', 'incomplete')`;

/**
 * Accounts idle for 23 months or more. Activity is a session, a sign-in or any
 * product event, but not our own mails. Never admins, suspended accounts (abuse
 * handling needs them), accounts with a running or paid-up plan, or a live lab.
 */
async function idleAccounts(now: Date) {
	const cutoff = new Date(now.getTime() - (INACTIVE_DAYS - NOTICE_DAYS) * DAY).toISOString();
	const nowIso = now.toISOString();
	return (await db.execute(sql`
		SELECT * FROM (
			SELECT u.id, u.email,
				greatest(u.created_at,
					(SELECT max(s.updated_at) FROM session s WHERE s.user_id = u.id),
					(SELECT max(e.created_at) FROM event e WHERE e.user_id = u.id AND e.name NOT LIKE 'mail\\_%')
				) AS last_active,
				(SELECT max(e.created_at) FROM event e WHERE e.user_id = u.id AND e.name = 'mail_inactive') AS warned_at
			FROM "user" u
			WHERE u.created_at < ${cutoff}
			AND coalesce(u.role, 'user') <> 'admin' AND NOT coalesce(u.banned, false)
			AND NOT EXISTS (SELECT 1 FROM subscription s WHERE s.user_id = u.id
				AND (s.status IN ${RUNNING} OR s.current_period_end > ${nowIso}))
			AND NOT EXISTS (SELECT 1 FROM member m JOIN subscription s ON s.organization_id = m.organization_id
				WHERE m.user_id = u.id AND (s.status IN ${RUNNING} OR s.current_period_end > ${nowIso}))
			AND NOT EXISTS (SELECT 1 FROM environment v WHERE v.user_id = u.id
				AND v.state IN ('requested', 'provisioning', 'ready'))
		) a WHERE a.last_active < ${cutoff}
		LIMIT 200`)) as unknown as {
		id: string;
		email: string;
		last_active: string | Date;
		warned_at: string | Date | null;
	}[];
}

/** Runs once a day: warns, then deletes accounts nobody used for 24 months. */
export async function inactiveAccounts(now = new Date()) {
	let warned = 0;
	let deleted = 0;
	for (const r of await idleAccounts(now)) {
		const last = new Date(r.last_active);
		const step = retention(last, r.warned_at ? new Date(r.warned_at) : null, now);
		if (step === 'warn') {
			const on = new Date(
				Math.max(now.getTime() + NOTICE_DAYS * DAY, last.getTime() + INACTIVE_DAYS * DAY)
			);
			const date = new Intl.DateTimeFormat('en-GB', {
				dateStyle: 'long',
				timeZone: 'UTC'
			}).format(on);
			const body = `You have not used your KubeLab account for almost two years. We delete inactive accounts after two years. Sign in before ${date} to keep your account, your progress and your certificates.`;
			// A service mail: it cannot be turned off in Settings, Notifications.
			await send({
				to: r.email,
				subject: `Your KubeLab account will be deleted on ${date}`,
				text: `${body}\n\nSign in: ${ORIGIN}/login`,
				html: layout('Keep your KubeLab account', body, {
					label: 'Sign in',
					url: `${ORIGIN}/login`
				})
			});
			await track('mail_inactive', r.id);
			warned++;
		} else if (step === 'delete') {
			try {
				await cancelForDeletion(r.id);
			} catch (e) {
				if (e instanceof BillingError) continue; // pays for a team: support hands it over
				throw e;
			}
			await purgeAccount(r.id);
			await track('account_deleted_inactive', null);
			deleted++;
		}
	}
	return { warned, deleted };
}

let timer: ReturnType<typeof setInterval> | undefined;
/** Once a minute after start, then daily. Repeating a run warns and deletes nothing twice. */
export function startRetentionJob() {
	// ponytail: in-process timer for one web replica, like the mail jobs.
	if (timer) return;
	const run = () =>
		inactiveAccounts()
			.then(
				({ warned, deleted }) =>
					(warned || deleted) &&
					console.info(`retention warned ${warned}, deleted ${deleted}`)
			)
			.catch((e) => console.error('retention job failed', e));
	timer = setInterval(run, DAY);
	setTimeout(run, 60_000);
}
