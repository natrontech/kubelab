// Admin actions that both the admin pages and the admin MCP's act tools run (ADR 0022). Each
// writes its audit row before it acts. From the MCP, the row also names the client.
import { fail } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { setting, supportMessage } from '#lib/server/db/schema.ts';
import { auth } from '#lib/server/auth.ts';
import { bonusKey, bonusPrefix } from '#lib/server/lab.ts';
import { SUPPORT_STATUSES, findUser } from '#lib/server/admin-read.ts';
import { audit } from '#lib/server/events.ts';

export const MAX_HOURS = 20;
/** Bonus hours per account and month, from the page and the MCP together. */
export const MAX_MONTH_HOURS = 60;
export const MAX_DRAFT = 4000;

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
	if (!/^[0-9a-f-]{36}$/i.test(id) || !SUPPORT_STATUSES.includes(status))
		throw new ActError('Pick a valid status.');
	const saved = await db
		.update(supportMessage)
		.set({ status })
		.where(eq(supportMessage.id, id))
		.returning({ id: supportMessage.id });
	if (!saved.length) throw new ActError('This message no longer exists.', 404);
	await audit('admin_support_status', adminId, { message: id, status, ...via });
}

/** A reply for an admin to send from their own mail app. KubeLab sends nothing. */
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
