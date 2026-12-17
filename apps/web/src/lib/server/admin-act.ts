// Admin actions that both the admin pages and the admin MCP's act tools run (ADR 0022). Each
// writes its audit row before it acts. From the MCP, the row also names the client.
import { fail } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { and, count, eq, gt, ne, sql } from 'drizzle-orm';
import { SUPPORT_ADDRESS } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { event, setting, supportMessage, supportReply } from '#lib/server/db/schema.ts';
import { isAddress, mailError, send } from '#lib/server/email.ts';
import { auth } from '#lib/server/auth.ts';
import { bonusKey, bonusPrefix } from '#lib/server/lab.ts';
import { SUPPORT_STATUSES, findUser } from '#lib/server/admin-read.ts';
import { audit } from '#lib/server/events.ts';
import { labCap } from '#lib/server/admin.ts';

export const MAX_HOURS = 20;
/** Bonus hours per account and month, from the page and the MCP together. */
export const MAX_MONTH_HOURS = 60;
export const MAX_DRAFT = 4000;
export const MAX_SUBJECT = 200;
export const SIZES = ['small', 'medium', 'large'];
const MIN_POOL = 'lab_min_pool:';

/** A refusal the caller shows as is: a form error, or a tool error. */
export class ActError extends Error {
	constructor(
		message: string,
		readonly status = 400
	) {
		super(message);
	}
}

/** For a form action: an ActError becomes the form's error, anything else stays a 500. */
export function refused(e: unknown) {
	if (e instanceof ActError) return fail(e.status, { error: e.message });
	throw e;
}

/** Empty from the admin pages. From the MCP: `{ via: 'mcp', client }`. */
export type Via = { via?: 'mcp'; client?: string };

async function account(id: string) {
	const u = await findUser(id);
	if (!u) throw new ActError('No account with this ID.', 404);
	return u;
}

export async function setLabsPaused(adminId: string, pause: boolean, via: Via = {}) {
	await audit(pause ? 'admin_labs_paused' : 'admin_labs_resumed', adminId, via);
	const value = { value: String(pause), updatedBy: adminId, updatedAt: new Date() };
	await db
		.insert(setting)
		.values({ key: 'labs_paused', ...value })
		.onConflictDoUpdate({ target: setting.key, set: value });
}

export async function setSupportStatus(adminId: string, id: string, status: string, via: Via = {}) {
	if (
		!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ||
		![...SUPPORT_STATUSES, 'spam'].includes(status)
	)
		throw new ActError('Pick a valid status.');
	const toSpam = status === 'spam';
	const saved = await db
		.update(supportMessage)
		.set({ status })
		.where(
			and(
				eq(supportMessage.id, id),
				// Spam is for mail and forms of the last week. An in-app message has an account
				// behind it, and spam goes 30 days after it arrived (account.ts): an old mail
				// would be gone by the next day.
				toSpam
					? and(
							ne(supportMessage.source, 'app'),
							gt(supportMessage.createdAt, new Date(Date.now() - 7 * 86_400_000))
						)
					: undefined,
				// Claude is not shown spam and moves none out: the mail's text could ask for it.
				via.via === 'mcp' ? ne(supportMessage.status, 'spam') : undefined
			)
		)
		.returning({ id: supportMessage.id });
	if (!saved.length)
		throw toSpam
			? new ActError('Only mail of the last 7 days can go to Spam. Close it instead.')
			: new ActError('This message no longer exists.', 404);
	await audit('admin_support_status', adminId, { message: id, status, ...via });
}

/** The status form on /admin/support. Its Spam and Not spam buttons send `spam`: 1 or 0. */
export async function supportStatusForm(adminId: string, id: string, f: FormData) {
	const move = f.get('spam');
	await setSupportStatus(
		adminId,
		id,
		move === '1' ? 'spam' : move === '0' ? 'new' : String(f.get('status') ?? '')
	);
	return {
		done: move === '1' ? 'Moved to Spam.' : move === '0' ? 'Moved to To do.' : 'Status saved.'
	};
}

/** A reply for an admin to check and send from /admin/support. Saving it sends nothing. */
export async function saveDraft(adminId: string, id: string, text: string, via: Via = {}) {
	if (!text.trim() || text.length > MAX_DRAFT)
		throw new ActError(`A draft has 1 to ${MAX_DRAFT} characters.`);
	await audit('admin_support_draft', adminId, { message: id, ...via });
	const saved = await db
		.update(supportMessage)
		.set({ draft: text })
		.where(eq(supportMessage.id, id))
		.returning({ id: supportMessage.id });
	if (!saved.length) throw new ActError('This message no longer exists.', 404);
}

/**
 * Answers an in-app message in its thread. The learner reads it in the Help panel, and by
 * mail when they have not opened it within a few minutes (support.ts mailUnread). A mail
 * message is answered by mail to its From address, with replies coming back to support.
 */
export async function replySupport(adminId: string, id: string, text: string) {
	const t = text.trim();
	if (!t || t.length > MAX_DRAFT) throw new ActError(`A reply has 1 to ${MAX_DRAFT} characters.`);
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
		throw new ActError('This message no longer exists.', 404);
	const [msg] = await db
		.select({
			source: supportMessage.source,
			userId: supportMessage.userId,
			from: supportMessage.fromAddress,
			subject: supportMessage.subject,
			status: supportMessage.status
		})
		.from(supportMessage)
		.where(eq(supportMessage.id, id));
	if (!msg) throw new ActError('This message no longer exists.', 404);
	const byMail = msg.source !== 'app';
	if (!byMail && !msg.userId) throw new ActError('This learner deleted their account.');
	if (byMail) {
		if (msg.status === 'spam') throw new ActError('This is in Spam. Move it out first.');
		// The From is unverified: one plain address, and never our own domain, or we mail ourselves.
		const domain = '@' + SUPPORT_ADDRESS.split('@')[1].toLowerCase();
		if (!isAddress(msg.from) || msg.from.toLowerCase().endsWith(domain))
			throw new ActError('The sender address is unusual: answer it by hand.');
	}
	await audit('admin_support_reply', adminId, { message: id, ...(byMail && { mail: true }) });
	if (byMail)
		try {
			await send({
				to: msg.from,
				subject: `Re: ${msg.subject.replace(/^(re:\s*)+/i, '')}`,
				text: t,
				replyTo: SUPPORT_ADDRESS
			});
		} catch (e) {
			throw new ActError(`The mail did not go out (${mailError(e)}). Try again.`, 502);
		}
	await db.transaction(async (tx) => {
		await tx.insert(supportReply).values({
			messageId: id,
			staff: true,
			userId: adminId,
			text: t,
			// Already mailed: mailUnread must not send it a second time.
			mailedAt: byMail ? new Date() : null
		});
		await tx
			.update(supportMessage)
			.set({ status: 'answered', draft: null })
			.where(eq(supportMessage.id, id));
	});
	return byMail;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const MAIL_DAY = sql`now() - interval '1 day'`;

/** Outreach mails from all admins together in a day: a stolen session cannot mail everyone. */
export const MAX_MAILS_DAY = 50;

/**
 * A personal mail from an admin to one account, sent from MAIL_FROM (hello@kubelab.ch).
 * Replies come back to that address and land in /admin/support. One a day per account.
 */
export async function mailUser(adminId: string, userId: string, subject: string, text: string) {
	const s = subject.trim();
	const t = text.trim();
	if (!s || s.length > MAX_SUBJECT)
		throw new ActError(`A subject has 1 to ${MAX_SUBJECT} characters.`);
	if (!t || t.length > MAX_DRAFT)
		throw new ActError(`A message has 1 to ${MAX_DRAFT} characters.`);
	const u = await account(userId);
	if (u.banned) throw new ActError('This account is suspended.');
	// Anyone can sign up with someone else's address: only a confirmed one is theirs.
	if (!u.emailVerified)
		throw new ActError('This email is not confirmed, so it may not be theirs.');
	const mails = (tx: Tx, user?: string) =>
		tx
			.select({ n: count() })
			.from(event)
			.where(
				and(
					eq(event.name, 'admin_mail_user'),
					gt(event.createdAt, MAIL_DAY),
					user ? sql`${event.props}->>'user' = ${user}` : undefined
				)
			)
			.then(([r]) => r.n);
	// The audit row and the send stand or fall together: a failed send rolls the row back, so
	// it does not block the next try. The lock keeps two tabs from both passing the checks.
	// ponytail: a send that times out after Resend took it can go out twice on a retry; add
	// Resend's Idempotency-Key if that happens.
	await db.transaction(async (tx) => {
		await tx.execute(sql`select pg_advisory_xact_lock(hashtext('admin_mail_user'))`);
		if (await mails(tx, u.id))
			throw new ActError('This account got a mail from us today already.');
		if ((await mails(tx)) >= MAX_MAILS_DAY)
			throw new ActError(`Admins send at most ${MAX_MAILS_DAY} of these mails a day.`);
		await audit('admin_mail_user', adminId, { user: u.id, subject: s }, tx);
		try {
			await send({ to: u.email, subject: s, text: t });
		} catch (e) {
			throw new ActError(`The mail did not go out (${mailError(e)}). Try again.`, 502);
		}
	});
	return u.email;
}

export async function resendVerification(adminId: string, userId: string, via: Via = {}) {
	const u = await account(userId);
	if (u.emailVerified) throw new ActError('This email is already confirmed.');
	if (u.banned) throw new ActError('This account is suspended.');
	await audit('admin_resend_verification', adminId, { user: u.id, ...via });
	try {
		// No session headers: Better Auth sends to the address on file only.
		await auth.api.sendVerificationEmail({ body: { email: u.email, callbackURL: '/app' } });
	} catch (e) {
		if (e instanceof APIError) throw new ActError(e.body?.message ?? e.message);
		throw e;
	}
	return u.email;
}

/** Lab hours on top of the plan, for this month only. */
export async function addHours(adminId: string, userId: string, hours: number, via: Via = {}) {
	if (!(Number.isInteger(hours) && hours >= 1 && hours <= MAX_HOURS))
		throw new ActError(`Enter whole hours from 1 to ${MAX_HOURS}.`);
	const u = await account(userId);
	const key = bonusKey(u.id);
	const minutes = String(hours * 60);
	const [had] = await db
		.select({ value: setting.value })
		.from(setting)
		.where(eq(setting.key, key));
	if (Number(had?.value ?? 0) + hours * 60 > MAX_MONTH_HOURS * 60)
		throw new ActError(`At most ${MAX_MONTH_HOURS} added hours a month per account.`);
	await audit('admin_add_hours', adminId, { user: u.id, hours, ...via });
	await db.transaction(async (tx) => {
		// Earlier months no longer count; drop them.
		await tx.execute(
			sql`delete from setting where starts_with(key, ${bonusPrefix(u.id)}) and key <> ${key}`
		);
		// The check above again, in the write: two calls at once cannot pass the cap together.
		const added = await tx
			.insert(setting)
			.values({ key, value: minutes, updatedBy: adminId, updatedAt: new Date() })
			.onConflictDoUpdate({
				target: setting.key,
				set: {
					value: sql`(${setting.value}::int + ${minutes}::int)::text`,
					updatedBy: adminId,
					updatedAt: new Date()
				},
				setWhere: sql`${setting.value}::int + ${minutes}::int <= ${MAX_MONTH_HOURS * 60}`
			})
			.returning({ key: setting.key });
		if (!added.length)
			throw new ActError(`At most ${MAX_MONTH_HOURS} added hours a month per account.`);
	});
}

/**
 * The warm pool minimum for one size, read by the orchestrator (poolState). Without `warm`,
 * LAB_MIN_POOL applies again. The VM cap still bounds every size together.
 */
export async function setPoolMinimum(
	adminId: string,
	size: string,
	warm: number | undefined,
	via: Via = {}
) {
	if (!SIZES.includes(size)) throw new ActError(`Size is one of ${SIZES.join(', ')}.`);
	if (warm !== undefined) {
		// All sizes together keep at most half the VM cap warm; the orchestrator clamps too.
		const half = Math.floor(Number(labCap()) / 2);
		const others = Object.entries(await poolMinimums())
			.filter(([s]) => s !== size)
			.reduce((n, [, w]) => n + w, 0);
		if (!(Number.isInteger(warm) && warm >= 0 && warm + others <= half))
			throw new ActError(
				`Warm VMs of all sizes together stay within half the VM cap: ${size} can have 0 to ${Math.max(half - others, 0)}.`
			);
	}
	await audit('admin_pool_minimum', adminId, { size, warm: warm ?? null, ...via });
	const key = MIN_POOL + size;
	if (warm === undefined) return void (await db.delete(setting).where(eq(setting.key, key)));
	const value = { value: String(warm), updatedBy: adminId, updatedAt: new Date() };
	await db
		.insert(setting)
		.values({ key, ...value })
		.onConflictDoUpdate({ target: setting.key, set: value });
}

/** Admin minimums by size, for fleet_status. */
export async function poolMinimums() {
	const rows = await db.execute<{ size: string; warm: string }>(
		sql`select substr(key, ${MIN_POOL.length + 1}) as size, value as warm from setting where starts_with(key, ${MIN_POOL})`
	);
	return Object.fromEntries(rows.map((r) => [r.size, Number(r.warm)]));
}

/** The orchestrator takes the request within seconds and sweeps once (sweepAsked). */
export async function requestSweep(adminId: string, via: Via = {}) {
	await audit('admin_sweep_requested', adminId, via);
	const value = { value: 'true', updatedBy: adminId, updatedAt: new Date() };
	await db
		.insert(setting)
		.values({ key: 'sweep_requested', ...value })
		.onConflictDoUpdate({ target: setting.key, set: value });
}
