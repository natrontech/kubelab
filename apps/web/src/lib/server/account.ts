// Account deletion, by the learner in Settings or by the retention job after 24
// months without activity (privacy policy, "How long").
import { ORIGIN } from '$app/env/private';
import { and, eq, lt, or, sql } from 'drizzle-orm';
import { auth } from '#lib/server/auth.ts';
import { BillingError, cancelForDeletion } from '#lib/server/billing.ts';
import { alone, db } from '#lib/server/db/index.ts';
import { event, setting, supportMessage } from '#lib/server/db/schema.ts';
import { layout, send } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { ACTIVE, bonusPrefix, discardLab } from '#lib/server/lab.ts';
import { oldServerErrors } from '#lib/server/errors.ts';
import { DAY, INACTIVE_DAYS, NOTICE_DAYS, retention } from '#lib/server/retention.ts';
import { m } from '#lib/paraglide/messages.js';
import { unusedClients } from '#lib/server/mcp/oauth.ts';

// A gateway that hangs costs 30 s per discard, and the nightly jobs delete hundreds
// of accounts in one transaction: after a failure, five minutes pass without a try.
let discardAgain = 0;

/** Deletes the user and their data. Billing must be settled first (cancelForDeletion). */
export async function purgeAccount(userId: string) {
	// The saved lab is in object storage, which only the gateway reaches. A gateway
	// that fails must not keep the account: its hourly prune deletes what is left.
	if (Date.now() >= discardAgain)
		await discardLab(userId).catch((e) => {
			discardAgain = Date.now() + 5 * 60_000;
			console.error('account deletion: saved lab not discarded', e);
		});
	// Events have no foreign key: keep the counts, drop the link to the person, also
	// where an admin action names them (props.user), and the subject of a mail to them.
	// ponytail: scans the event table per deletion; add an index on (props->>'user') once it is big.
	await db.update(event).set({ userId: null }).where(eq(event.userId, userId));
	await db
		.update(event)
		.set({ props: sql`${event.props} - 'user' - 'subject'` })
		.where(sql`${event.props}->>'user' = ${userId}`);
	await db.delete(supportMessage).where(eq(supportMessage.userId, userId));
	// A team only this user owns could never be managed or paid for again. A live team
	// plan blocked the deletion (cancelForDeletion); members, invites and old rows cascade.
	await db.execute(sql`
		DELETE FROM organization o
		WHERE EXISTS (SELECT 1 FROM member m WHERE m.organization_id = o.id
			AND m.user_id = ${userId} AND m.role = 'owner')
		AND NOT EXISTS (SELECT 1 FROM member m WHERE m.organization_id = o.id
			AND m.user_id <> ${userId} AND m.role = 'owner')
		AND NOT EXISTS (SELECT 1 FROM subscription s WHERE s.organization_id = o.id
			AND s.status IN ('active', 'trialing', 'past_due', 'unpaid', 'incomplete'))`);
	// Invites to the address are the person's too: a later owner of the address would
	// see them in an export. The ones they sent cascade on inviter_id.
	await db.execute(sql`
		DELETE FROM invitation WHERE lower(email) =
			(SELECT lower(email) FROM "user" WHERE id = ${userId})`);
	// Better Auth's own delete endpoint is off; the internal adapter deletes the
	// user, sessions and accounts. Our tables cascade on user_id.
	await (await auth.$context).internalAdapter.deleteUser(userId);
	// Lab hours an admin added are keyed by user id, without a foreign key.
	await db.delete(setting).where(sql`starts_with(${setting.key}, ${bonusPrefix(userId)})`);
}

const RUNNING = sql`('active', 'trialing', 'past_due', 'unpaid', 'incomplete')`;
const LIVE_LAB = sql.raw(`(${ACTIVE.map((s) => `'${s}'`).join(', ')})`); // constants only

type Idle = {
	id: string;
	email: string;
	locale: string | null;
	last_active: string | Date;
	warned_at: string | Date | null;
};

/**
 * Accounts idle for 23 months or more. Activity is a session, a sign-in or any
 * product event, but not our own mails. Never admins, suspended accounts (abuse
 * handling needs them), accounts with a running or paid-up plan, or a live lab.
 */
async function idleAccounts(now: Date, only?: string) {
	const cutoff = new Date(now.getTime() - (INACTIVE_DAYS - NOTICE_DAYS) * DAY).toISOString();
	const nowIso = now.toISOString();
	const noticeEnd = new Date(now.getTime() - NOTICE_DAYS * DAY).toISOString();
	const idleEnd = new Date(now.getTime() - INACTIVE_DAYS * DAY).toISOString();
	return (await db.execute(sql`
		SELECT * FROM (
			SELECT u.id, u.email, u.locale,
				greatest(u.created_at,
					(SELECT max(s.updated_at) FROM session s WHERE s.user_id = u.id AND s.impersonated_by IS NULL),
					(SELECT max(e.created_at) FROM event e WHERE e.user_id = u.id AND e.name NOT LIKE 'mail\\_%')
				) AS last_active,
				(SELECT max(e.created_at) FROM event e WHERE e.user_id = u.id AND e.name = 'mail_inactive') AS warned_at
			FROM "user" u
			WHERE u.created_at < ${cutoff} ${only ? sql`AND u.id = ${only}` : sql``}
			AND coalesce(u.role, 'user') <> 'admin' AND NOT coalesce(u.banned, false)
			AND NOT EXISTS (SELECT 1 FROM subscription s WHERE s.user_id = u.id
				AND (s.status IN ${RUNNING} OR s.current_period_end > ${nowIso}))
			AND NOT EXISTS (SELECT 1 FROM member m JOIN subscription s ON s.organization_id = m.organization_id
				WHERE m.user_id = u.id AND (s.status IN ${RUNNING} OR s.current_period_end > ${nowIso}))
			AND NOT EXISTS (SELECT 1 FROM environment v WHERE v.user_id = u.id
				AND v.state IN ${LIVE_LAB})
		) a WHERE a.last_active < ${cutoff}
		-- Only rows with a step to take, so accounts waiting out their notice do not fill the batch.
		AND (a.warned_at IS NULL OR a.warned_at < a.last_active
			OR (a.warned_at < ${noticeEnd} AND a.last_active < ${idleEnd}))
		ORDER BY a.last_active
		LIMIT 200`)) as unknown as Idle[];
}

/** Runs once a day: warns, then deletes accounts nobody used for 24 months. */
export async function inactiveAccounts(now = new Date()) {
	let warned = 0;
	let deleted = 0;
	const stepFor = (r: Idle) =>
		retention(new Date(r.last_active), r.warned_at ? new Date(r.warned_at) : null, now);
	for (const r of await idleAccounts(now)) {
		// One failing account (mail, Stripe) must not stop the rest; the next run retries it.
		try {
			const step = stepFor(r);
			if (step === 'warn') {
				await warn(r, now);
				warned++;
			} else if (step === 'delete') {
				// The batch is a snapshot: a sign-in or a lab start since then keeps the account.
				const [fresh] = await idleAccounts(now, r.id);
				if (!fresh || stepFor(fresh) !== 'delete') continue;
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
		} catch (e) {
			console.error('retention failed for one account', e);
		}
	}
	return { warned, deleted };
}

async function warn(r: Idle, now: Date) {
	const on = new Date(
		Math.max(
			now.getTime() + NOTICE_DAYS * DAY,
			new Date(r.last_active).getTime() + INACTIVE_DAYS * DAY
		)
	);
	// In the language the learner signed up in (user.locale, ADR 0013).
	const locale = r.locale === 'de' ? 'de' : 'en';
	const date = new Intl.DateTimeFormat(locale === 'de' ? 'de-CH' : 'en-GB', {
		dateStyle: 'long',
		timeZone: 'UTC'
	}).format(on);
	const body = m.mail_inactive_body({ date }, { locale });
	const button = m.mail_inactive_button({}, { locale });
	// A service mail: it cannot be turned off in Settings, Notifications.
	await send({
		to: r.email,
		subject: m.mail_inactive_subject({ date }, { locale }),
		text: `${body}\n\n${button}: ${ORIGIN}/login`,
		html: layout(
			m.mail_inactive_title({}, { locale }),
			body,
			{ label: button, url: `${ORIGIN}/login` },
			{ locale }
		)
	});
	await track('mail_inactive', r.id);
}

/**
 * Email sign-ups never confirmed within 7 days. The confirm link expired long ago, and the
 * account was never used: no sign-in ever (every session logs one), no GitHub login, no
 * purchase, no role or ban an admin set. Someone may have typed another person's address,
 * so they get no mail. The same address can sign up again.
 */
const unconfirmed = (now: Date, only?: string) =>
	db.execute(sql`
		SELECT u.id FROM "user" u
		WHERE NOT u.email_verified ${only ? sql`AND u.id = ${only}` : sql``}
		AND u.created_at < ${new Date(now.getTime() - 7 * DAY).toISOString()}
		AND coalesce(u.role, 'user') = 'user' AND NOT coalesce(u.banned, false)
		AND NOT EXISTS (SELECT 1 FROM event e WHERE e.user_id = u.id AND e.name = 'sign_in')
		AND NOT EXISTS (SELECT 1 FROM session s WHERE s.user_id = u.id)
		AND NOT EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id <> 'credential')
		AND NOT EXISTS (SELECT 1 FROM subscription s WHERE s.user_id = u.id)
		AND NOT EXISTS (SELECT 1 FROM lab_pack p WHERE p.user_id = u.id)
		LIMIT 500`) as unknown as Promise<{ id: string }[]>;

export async function unconfirmedAccounts(now = new Date()) {
	let deleted = 0;
	for (const r of await unconfirmed(now)) {
		try {
			// The batch is a snapshot: the address may have been confirmed since.
			if (!(await unconfirmed(now, r.id)).length) continue;
			await purgeAccount(r.id);
			deleted++;
		} catch (e) {
			console.error('unconfirmed account purge failed', e);
		}
	}
	return deleted;
}

/**
 * Support and workshop requests are kept 12 months (privacy policy, "How long"), mail filed
 * as spam 30 days from when it arrived.
 */
export const oldSupportMessages = (now = Date.now()) =>
	db
		.delete(supportMessage)
		.where(
			or(
				lt(supportMessage.createdAt, new Date(now - 365 * DAY)),
				and(
					eq(supportMessage.status, 'spam'),
					lt(supportMessage.createdAt, new Date(now - 30 * DAY))
				)
			)
		);

let timer: ReturnType<typeof setInterval> | undefined;
/** Once a minute after start, then daily. Repeating a run warns and deletes nothing twice. */
export function startRetentionJob() {
	if (timer) return;
	const run = () =>
		alone('retention', async () => {
			await oldSupportMessages();
			await oldServerErrors();
			const clients = await unusedClients();
			const unconfirmed = await unconfirmedAccounts();
			return { ...(await inactiveAccounts()), unconfirmed, clients };
		})
			.then(
				(r) =>
					r &&
					(r.warned || r.deleted || r.unconfirmed || r.clients) &&
					console.info(
						`retention warned ${r.warned}, deleted ${r.deleted}, unconfirmed ${r.unconfirmed}, OAuth clients ${r.clients}`
					)
			)
			.catch((e) => console.error('retention job failed', e));
	timer = setInterval(run, DAY);
	setTimeout(run, 60_000);
}
