// Invite a friend (plans.ts `invite`). /r/<code> sets REF_COOKIE. Confirming the
// address records who invited the new account, from the confirming browser's cookie.
// Its first finished exercise gives both sides an hour pack.
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, isNotNull, isNull, like, ne, or, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { badge, labPack, referral, user } from '#lib/server/db/schema.ts';
import { inbox } from '#lib/server/limit.ts';
import { hourPack, inviteGrant } from '#lib/plans.ts';

export const REF_COOKIE = 'kl_ref';
const PREFIX = 'referral:';
// 48 random bits: a clash is unlikely, and the unique index refuses it.
const newCode = () => randomBytes(6).toString('base64url');
export const isCode = (s: string) => /^[\w-]{8}$/.test(s);

// The accounts that signed in on this browser, as short hashes joined by dots: an invite
// between two of them pays nothing. ponytail: incognito or a second device gets past it.
export const SEEN_COOKIE = 'kl_seen';
const tag = (id: string) => createHash('sha256').update(id).digest('base64url').slice(0, 10);
/** The cookie value with this account first, at most the 10 latest accounts. */
export function seenWith(cookie: string | undefined, userId: string) {
	const me = tag(userId);
	const rest = (cookie?.split('.') ?? []).filter((t) => /^[\w-]{10}$/.test(t) && t !== me);
	return [me, ...rest].slice(0, 10).join('.');
}
const seenIn = (cookie: string | undefined, userId: string) =>
	!!cookie?.split('.').includes(tag(userId));

/** The account's invite code, made on first use. */
export async function codeOf(userId: string) {
	await db
		.insert(referral)
		.values({ userId, code: newCode() })
		.onConflictDoNothing({ target: referral.userId });
	const [r] = await db
		.select({ code: referral.code })
		.from(referral)
		.where(eq(referral.userId, userId));
	return r!.code;
}

/** The account that owns this code. */
export async function inviter(code: string) {
	if (!isCode(code)) return null;
	const [r] = await db
		.select({ userId: referral.userId })
		.from(referral)
		.where(eq(referral.code, code));
	return r?.userId ?? null;
}

/** Remembers who invited a new account, unless the inviter signed in on this browser (`seen`). */
export async function recordReferral(
	userId: string,
	code: string | undefined,
	seen: string | undefined
) {
	const by = code && (await inviter(code));
	if (!by || by === userId || seenIn(seen, by)) return;
	// One inbox, one invite: me+1@ and m.e@ reach the same mailbox as me@ (inbox()).
	const [me] = await db.select({ email: user.email }).from(user).where(eq(user.id, userId));
	const known = await db
		.select({ email: user.email })
		.from(user)
		.leftJoin(referral, eq(referral.userId, user.id))
		.where(and(ne(user.id, userId), or(eq(user.id, by), eq(referral.referredBy, by))));
	if (!me || known.some((k) => inbox(k.email) === inbox(me.email))) return;
	await db
		.insert(referral)
		.values({ userId, code: newCode(), referredBy: by })
		.onConflictDoNothing({ target: referral.userId });
}

/** Minutes this account got from invites, counted against invite.cap. */
async function gifted(tx: Pick<typeof db, 'select'>, userId: string) {
	const [r] = await tx
		.select({ m: sql<number>`coalesce(sum(${labPack.minutes}), 0)::int` })
		.from(labPack)
		.where(and(eq(labPack.userId, userId), like(labPack.id, `${PREFIX}%`)));
	return r?.m ?? 0;
}

export const inviteMinutes = (userId: string) => gifted(db, userId);

/**
 * Gives out the hours of invites this account is part of, on either side, once the
 * invited account finished its first exercise (the first-steps badge, the
 * "First check passed" goal). Runs where the hours matter: lab start and Billing.
 */
export async function settleReferrals(userId: string, now = new Date()) {
	const due = await db
		.select({ id: referral.userId })
		.from(referral)
		.innerJoin(badge, and(eq(badge.userId, referral.userId), eq(badge.badge, 'first-steps')))
		.where(
			and(
				or(eq(referral.userId, userId), eq(referral.referredBy, userId)),
				isNotNull(referral.referredBy),
				isNull(referral.rewardedAt)
			)
		);
	const expiresAt = new Date(now.getTime() + hourPack.days * 86_400_000);
	for (const { id } of due)
		await db.transaction(async (tx) => {
			// The update claims the invite: a parallel settle finds nothing left to do.
			const [r] = await tx
				.update(referral)
				.set({ rewardedAt: now })
				.where(and(eq(referral.userId, id), isNull(referral.rewardedAt)))
				.returning({ by: referral.referredBy });
			if (!r?.by) return;
			const sides = [
				[id, 'invited'],
				[r.by, 'inviter']
			] as const;
			// Two friends finishing at once must not both fit under the cap.
			for (const to of [id, r.by].sort())
				await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${PREFIX + to}))`);
			for (const [to, side] of sides) {
				const minutes = inviteGrant(await gifted(tx, to));
				if (minutes > 0)
					await tx
						.insert(labPack)
						.values({
							id: `${PREFIX}${id}:${side}`,
							userId: to,
							minutes,
							boughtAt: now,
							expiresAt
						})
						.onConflictDoNothing();
			}
		});
}

/** Invite packs are gifts: they do not count as purchases. */
export const isInvitePack = (id: string) => id.startsWith(PREFIX);
