import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { and, eq, gt, like, lte } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { verification } from '#lib/server/db/auth.schema.ts';

// A password chosen at sign-up joins the account only when the browser that chose it
// confirms the address. Anyone can sign up with someone else's address; the owner's
// click from their own mail must not confirm a stranger's password.
const COOKIE = 'kl_pw';
const PATH = '/api/auth/verify-email';
const DAY = 86_400;
const PREFIX = 'signup-password-';

/** The password hash and the name the sign-up form sent. */
type Held = { hash: string; name: string };
const key = (userId: string, nonce: string) =>
	`${PREFIX}${userId}-${createHash('sha256').update(nonce).digest('hex')}`;

/**
 * Keeps the password hash server-side until this browser opens the confirmation link.
 * Without a user (a confirmed address) only the cookie goes out, so the answer looks alike.
 */
export async function holdPassword(cookies: Cookies, userId: string | undefined, held: Held) {
	const nonce = randomBytes(32).toString('base64url');
	cookies.set(COOKIE, nonce, { path: PATH, httpOnly: true, sameSite: 'lax', maxAge: DAY });
	if (!userId) return;
	await db
		.delete(verification)
		.where(
			and(
				like(verification.identifier, `${PREFIX}%`),
				lte(verification.expiresAt, new Date())
			)
		);
	await db.insert(verification).values({
		id: crypto.randomUUID(),
		identifier: key(userId, nonce),
		value: JSON.stringify(held),
		expiresAt: new Date(Date.now() + DAY * 1000)
	});
}

/** What this browser chose at sign-up, once; null from any other browser. */
export async function takePassword(cookies: Cookies, userId: string): Promise<Held | null> {
	const nonce = cookies.get(COOKIE);
	// The cookie stays until it expires: Better Auth answers this request itself, so a
	// delete here would never reach the browser. The row below works once.
	if (!nonce) return null;
	const [row] = await db
		.delete(verification)
		.where(
			and(
				eq(verification.identifier, key(userId, nonce)),
				gt(verification.expiresAt, new Date())
			)
		)
		.returning({ value: verification.value });
	return row ? (JSON.parse(row.value) as Held) : null;
}
