import {
	ORIGIN,
	BETTER_AUTH_SECRET,
	GITHUB_CLIENT_ID,
	GITHUB_CLIENT_SECRET,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET,
	ADMIN_EMAILS
} from '$app/env/private';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getOAuthState, getSessionFromCtx } from 'better-auth/api';
import { admin, emailOTP, magicLink, organization, twoFactor } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';
import { layout, mailError, send } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { welcome } from '#lib/server/mail-jobs.ts';
import { recordReferral, REF_COOKIE } from '#lib/server/referral.ts';
import { needsTwoFactorSetup, refusedSession, type Who } from '#lib/mfa.ts';
import { and, count, eq, gt, inArray, isNull, like, lte, ne } from 'drizzle-orm';
import { workshop, workshopMember } from '#lib/server/db/schema.ts';
import {
	account,
	passkey as passkeys,
	session,
	user,
	verification
} from '#lib/server/db/auth.schema.ts';
import { ipAddress } from '#lib/server/client-ip.ts';
import { takePassword } from '#lib/server/pending-password.ts';
import { client, inbox, wait } from '#lib/server/limit.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/paraglide/runtime.js';

// Sign-in, reset and confirm mails to one inbox: at most 5 an hour per network and 30
// in all. Better Auth limits per address (IPv6 per /64), which a host with many
// addresses walks around to flood an inbox and spend the sender's reputation. A cap on
// the inbox alone would let anyone silence a victim's own sign-in mail with 5 requests.
const mailable = (email: string) => {
	const key = `auth-mail:${inbox(email)}`;
	return wait(`${key}:${client(getRequestEvent())}`, 5) === 0 && wait(key, 30) === 0;
};

// A mail goes out in the language the user signed up in (user.locale, ADR 0013). The
// /api/auth URLs that send most mails carry no /de, so the request cannot tell.
const lang = (u: object | null | undefined): Locale =>
	u && 'locale' in u && u.locale === 'de' ? 'de' : 'en';

// Whether the reset mail of a request went out, for a caller that waits for it. It never
// rejects: on the public endpoint nobody waits, and an unhandled rejection ends the process.
const resetMails = new WeakMap<object, Promise<boolean>>();
export const resetMail = (event: object) => resetMails.get(event);

// Passkeys are bound to the public host, so dev, kind and prod each get their own.
const site = new URL(ORIGIN);

const social: Record<string, { clientId: string; clientSecret: string }> = {};
if (GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET)
	social.github = { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET };
if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET)
	social.google = { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET };
export const socialProviders = Object.keys(social);

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg' }),
	// Sign-up goes through our form action (ALTCHA, disposable-mail block).
	// Email codes are for sign-in only; the other email-otp flows stay off.
	disabledPaths: [
		'/sign-up/email',
		'/email-otp/verify-email',
		'/email-otp/check-verification-otp',
		'/email-otp/request-password-reset',
		'/forget-password/email-otp',
		'/email-otp/reset-password',
		'/email-otp/request-email-change',
		'/email-otp/change-email'
	],
	// Set by our sign-up form and a provider sign-up (databaseHooks), never by a client.
	user: { additionalFields: { locale: { type: 'string', required: false, input: false } } },
	emailAndPassword: {
		enabled: true,
		requireEmailVerification: true,
		minPasswordLength: 10,
		revokeSessionsOnPasswordReset: true,
		// Not awaited: a known address must answer as fast as an unknown one. The signed-in
		// "Email me a link" (settings/account) waits for it through resetMail.
		sendResetPassword: async ({ user, url }) => {
			const event = getRequestEvent();
			if (!mailable(user.email)) {
				resetMails.set(event, Promise.resolve(false));
				return;
			}
			const locale = lang(user);
			const sent = send({
				to: user.email,
				subject: m.mail_reset_subject({}, { locale }),
				text: m.mail_reset_text({ url }, { locale }),
				html: layout(
					m.mail_reset_title({}, { locale }),
					m.mail_reset_body({}, { locale }),
					{ label: m.mail_reset_button({}, { locale }), url },
					{ locale }
				)
			});
			resetMails.set(
				event,
				sent.then(
					() => true,
					(e) => {
						console.error('reset mail failed', mailError(e));
						return false;
					}
				)
			);
		}
	},
	emailVerification: {
		sendOnSignUp: true,
		// As long as the held sign-up password (pending-password.ts); the default is an hour.
		expiresIn: 86_400,
		autoSignInAfterVerification: true,
		// The sign-up password joins only from the browser that chose it (pending-password.ts).
		// Whatever reached the account before the owner's click is unproven: a provider
		// account, a passkey, sessions. Only what this browser chose at sign-up joins.
		// A password that exists already stays: sign-up stores none, so it came through a
		// reset link to the inbox, later than the sign-up.
		beforeEmailVerification: async (u) => {
			const { cookies } = getRequestEvent();
			const held = await takePassword(cookies, u.id);
			// The invite too: a stranger's sign-up with this address must not bind theirs.
			await recordReferral(u.id, cookies.get(REF_COOKIE));
			cookies.delete(REF_COOKIE, { path: '/' });
			await db
				.delete(account)
				.where(and(eq(account.userId, u.id), ne(account.providerId, 'credential')));
			await db.delete(passkeys).where(eq(passkeys.userId, u.id));
			await db.delete(session).where(eq(session.userId, u.id));
			if (!held) return;
			await db.update(user).set({ name: held.name }).where(eq(user.id, u.id));
			const { internalAdapter } = await auth.$context;
			if (!(await internalAdapter.findCredentialAccount(u.id)))
				await internalAdapter.linkAccount({
					userId: u.id,
					providerId: 'credential',
					accountId: u.id,
					password: held.hash
				});
		},
		afterEmailVerification: async (u) => {
			await track('email_verified', u.id, { method: 'email' });
			welcome(u);
		},
		// The link opens a page with a button: mail scanners that open links must not use it up.
		// Not awaited: a slow or failed send must not tell that an unconfirmed account exists.
		sendVerificationEmail: async ({ user, url: api }) => {
			if (!mailable(user.email)) return;
			// At sign-up the form stored the page language just before this call.
			const locale = lang(user);
			const page = locale === 'de' ? '/de/confirm-email' : '/confirm-email';
			const url = `${ORIGIN}${page}${new URL(api).search}`;
			void send({
				to: user.email,
				subject: m.mail_confirm_subject({}, { locale }),
				text: m.mail_confirm_text({ url }, { locale }),
				html: layout(
					m.mail_confirm_title({}, { locale }),
					m.mail_confirm_body({}, { locale }),
					{ label: m.mail_confirm_button({}, { locale }), url },
					{ locale }
				)
			}).catch((e) => console.error('confirm mail failed', e));
		}
	},
	socialProviders: social,
	// No trustedProviders: those would link a provider account whose email the
	// provider has not verified to the KubeLab account with that address.
	account: { accountLinking: { enabled: true } },
	rateLimit: {
		enabled: true,
		window: 60,
		max: 30,
		storage: 'memory',
		// It checks a two-factor code for accounts that have one (hooks.before).
		customRules: {
			'/passkey/verify-registration': { window: 10, max: 3 },
			// Both take the password: a stolen session must not guess it at 30 a minute.
			'/two-factor/enable': { window: 60, max: 5 },
			'/two-factor/disable': { window: 60, max: 5 }
		}
	},
	advanced: { ipAddress },
	databaseHooks: {
		user: {
			create: {
				before: async (u, ctx) => {
					// A provider sign-up brings the page language in the OAuth state (SocialButtons).
					// The browser sets it, so only 'de' counts.
					const state = ctx?.path?.startsWith('/callback/')
						? await getOAuthState().catch(() => null)
						: null;
					return {
						data: {
							...u,
							role: ADMIN_EMAILS.includes(u.email.toLowerCase()) ? 'admin' : 'user',
							...(state?.locale === 'de' && { locale: 'de' })
						}
					};
				},
				after: async (u) => {
					// A social provider confirms the address at sign-up.
					const method = u.emailVerified ? 'social' : 'email';
					await track('signup', u.id, { method });
					if (u.emailVerified) {
						// The provider proved the address: the invite of this browser counts.
						// An email sign-up records it at confirmation (beforeEmailVerification).
						const { cookies } = getRequestEvent();
						await recordReferral(u.id, cookies.get(REF_COOKIE));
						cookies.delete(REF_COOKIE, { path: '/' });
						await track('email_verified', u.id, { method });
						welcome(u);
					}
				}
			},
			update: {
				// Only the disable endpoint turns two-factor off, after its code check.
				before: async (data, ctx) => {
					if (
						'twoFactorEnabled' in data &&
						!data.twoFactorEnabled &&
						ctx?.path !== '/two-factor/disable'
					)
						return false;
				},
				// A new second factor ends every older session and trusted browser: they
				// proved less. Better Auth creates the caller's new session right after.
				after: async (u, ctx) => {
					if (ctx?.path === '/two-factor/verify-totp') {
						await ctx.context.internalAdapter.deleteUserSessions(u.id);
						await forgetTrustedBrowsers(u.id);
					}
					if (ctx?.path === '/two-factor/disable') await forgetTrustedBrowsers(u.id);
					// A role change forgets trusted browsers: admins have none. A new admin
					// without two-factor proves the mailbox again, as older sessions may
					// rest on a leaked password.
					if (ctx?.path === '/admin/set-role') {
						await forgetTrustedBrowsers(u.id);
						if (needsTwoFactorSetup(u as Who))
							await ctx.context.internalAdapter.deleteUserSessions(u.id);
					}
					// A sign-in code or link to an unconfirmed account confirms it too, without
					// beforeEmailVerification. Its only update there sets emailVerified.
					// ponytail: timed bans (cleared at sign-in) would update here too; then check
					// that this update set emailVerified.
					if (
						u.emailVerified &&
						(ctx?.path === '/sign-in/email-otp' || ctx?.path === '/magic-link/verify')
					) {
						const { cookies } = getRequestEvent();
						await recordReferral(u.id, cookies.get(REF_COOKIE));
						cookies.delete(REF_COOKIE, { path: '/' });
					}
				}
			}
		},
		account: {
			create: {
				// A refused social sign-in must not leave its provider linked either.
				before: async (a, ctx) => {
					if (!ctx?.path || !/^\/(callback\/|sign-in\/social)/.test(ctx.path)) return;
					const u = await ctx.context.internalAdapter.findUserById(a.userId);
					if (u && refusedSession(ctx.path, u as Who)) return false;
				},
				after: async (a, ctx) => {
					if (ctx?.path === '/reset-password') await forgetTrustedBrowsers(a.userId);
				}
			},
			update: {
				after: async (a, ctx) => {
					if (ctx?.path === '/reset-password' && a.userId)
						await forgetTrustedBrowsers(a.userId);
				}
			}
		},
		verification: {
			create: {
				// Admins never skip the code: no "trust this browser" for them.
				before: async (v, ctx) => {
					if (!v.identifier.startsWith('trust-device-') || !ctx) return;
					const u = await ctx.context.internalAdapter.findUserById(v.value);
					if ((u as Who | null)?.role === 'admin') return false;
				}
			}
		},
		session: {
			create: {
				// Redirect flows (email link, social) land on /login?error=... when refused;
				// JSON forms get a clear error instead.
				before: async (s, ctx) => {
					if (!ctx?.path) return;
					const u = await ctx.context.internalAdapter.findUserById(s.userId);
					// Runs before the two-factor plugin reads the trust cookie, so an admin's
					// trusted browser (from before the promotion) never skips the code.
					if (ctx.path === '/sign-in/email' && (u as Who | null)?.role === 'admin')
						await forgetTrustedBrowsers(s.userId);
					const why = u ? refusedSession(ctx.path, u as Who) : '';
					if (!why) return;
					if (why === 'admin-email-first' && ctx.path === '/sign-in/email')
						throw new APIError('FORBIDDEN', {
							code: 'ADMIN_EMAIL_FIRST',
							message:
								'Admins without two-factor sign in with an email code or link first.'
						});
					if (ctx.path === '/sign-in/email-otp')
						throw new APIError('FORBIDDEN', {
							code: 'TWO_FACTOR_REQUIRED',
							message: 'This account uses two-factor sign-in.'
						});
					return false;
				},
				// Sign-ins count as activity for the retention job (account.ts); sign-out deletes the session row.
				after: async (s) => {
					if (!(s as { impersonatedBy?: string | null }).impersonatedBy)
						await track('sign_in', s.userId);
				}
			}
		}
	},
	hooks: {
		before: createAuthMiddleware(async (ctx) => {
			// Better Auth splits roles on commas; we know exactly two.
			if (ctx.path === '/admin/set-role' && !['admin', 'user'].includes(ctx.body?.role))
				throw new APIError('BAD_REQUEST', {
					code: 'INVALID_ROLE',
					message: 'Role is admin or user.'
				});
			// Admins keep two-factor on. Everyone else turns it off with the password and a
			// current code, so a stolen session plus password cannot strip it.
			if (ctx.path === '/two-factor/disable') {
				const s = await sessionOrThrow(ctx);
				if ((s.user as Who).role === 'admin')
					throw new APIError('FORBIDDEN', {
						code: 'ADMIN_KEEPS_TWO_FACTOR',
						message: 'Admins keep two-factor sign-in on.'
					});
				// The password first: a typo must not use up a backup code.
				await auth.api.verifyPassword({
					headers: ctx.headers ?? new Headers(),
					body: { password: String(ctx.body?.password ?? '') }
				});
				await requireCode(ctx.headers, String(ctx.body?.code ?? ''), s.user.id);
			}
			// A passkey counts as both factors, so a stolen session alone must not add one:
			// a current code (allowPasskey), or without two-factor a recent sign-in (as for
			// account delete). Both are checked before the options: once the browser has created
			// the credential, a refusal leaves a passkey in the learner's manager that we never stored.
			if (
				ctx.path === '/passkey/verify-registration' ||
				ctx.path === '/passkey/generate-register-options'
			) {
				const s = await sessionOrThrow(ctx);
				if ((s.user as Who).twoFactorEnabled) {
					// The options use the pass up. Better Auth then finishes the registration only
					// with the signed challenge cookie of that call: the browser that spent the pass.
					if (ctx.path === '/passkey/generate-register-options') {
						const [ok] = await db
							.delete(verification)
							.where(
								and(
									eq(verification.identifier, passkeyPass(s.session.id)),
									gt(verification.expiresAt, new Date())
								)
							)
							.returning({ id: verification.id });
						if (!ok)
							throw new APIError('BAD_REQUEST', {
								code: 'CODE_REQUIRED',
								message: 'Type a code from your authenticator app or a backup code.'
							});
					}
				} else if (Date.now() - new Date(s.session.createdAt).getTime() > FRESH_SIGN_IN)
					throw new APIError('FORBIDDEN', {
						// Better Auth's own code for this: the security page already explains it.
						code: 'SESSION_NOT_FRESH',
						message:
							'Sign out and sign in again, then add the passkey within 10 minutes.'
					});
			}
			// With a session, these only finish enrollment. Once two-factor is on, a session's
			// code checks go through requireCode and its per-user limit. Our own nested calls
			// (auth.api, no request) pass.
			if (
				ctx.request &&
				(ctx.path === '/two-factor/verify-totp' ||
					ctx.path === '/two-factor/verify-backup-code')
			) {
				const s = await getSessionFromCtx(ctx);
				if (s && (s.user as Who).twoFactorEnabled)
					throw new APIError('FORBIDDEN', {
						code: 'ALREADY_SIGNED_IN',
						message: 'Two-factor is already on for this session.'
					});
			}
		})
	},
	plugins: [
		magicLink({
			disableSignUp: true,
			// Better Auth mails any address; disableSignUp applies only to the click.
			// The mail links to a page with a button, like the confirmation: a mail scanner that
			// opens the link must not use up the token before the learner clicks.
			sendMagicLink: async ({ email, url: api }) => {
				const { internalAdapter } = await auth.$context;
				const found = await internalAdapter.findUserByEmail(email);
				if (!found || !mailable(email)) return;
				const locale = lang(found.user);
				const url = `${ORIGIN}${locale === 'de' ? '/de' : ''}/sign-in-link${new URL(api).search}`;
				void send({
					to: email,
					subject: m.mail_link_subject({}, { locale }),
					text: m.mail_link_text({ url }, { locale }),
					html: layout(
						m.mail_link_title({}, { locale }),
						m.mail_link_body({}, { locale }),
						{ label: m.auth_sign_in({}, { locale }), url },
						{ locale }
					)
				}).catch((e) => console.error('sign-in link mail failed', e));
			}
		}),
		emailOTP({
			disableSignUp: true,
			otpLength: 6,
			expiresIn: 300,
			allowedAttempts: 3,
			storeOTP: 'hashed',
			rateLimit: { window: 60, max: 3 },
			// Not awaited: a known address must answer as fast as an unknown one.
			sendVerificationOTP: async ({ email, otp, type }) => {
				if (type !== 'sign-in' || !mailable(email)) return;
				void (async () => {
					const { internalAdapter } = await auth.$context;
					const locale = lang((await internalAdapter.findUserByEmail(email))?.user);
					await send({
						to: email,
						subject: m.mail_code_subject({ otp }, { locale }),
						text: m.mail_code_text({ otp }, { locale }),
						html: layout(
							m.mail_code_title({ otp }, { locale }),
							m.mail_code_body({}, { locale }),
							undefined,
							{ locale }
						)
					});
				})().catch((e) => console.error('sign-in code mail failed', e));
			}
		}),
		// Turning it on needs the password, so passwordless accounts set one first.
		// Turning it off, or adding a passkey while it is on, needs a code (hooks.before).
		twoFactor({ issuer: 'KubeLab' }),
		passkey({
			rpID: site.hostname,
			rpName: 'KubeLab',
			origin: site.origin,
			// Discoverable and user-verified: the passkey alone signs in and counts
			// as both factors.
			authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
		}),
		organization({
			allowUserToCreateOrganization: true,
			// Better Auth stops at 100 members. Checkout sells up to 1000 seats (billing.ts).
			membershipLimit: 1000,
			// Its invite cap counts at most 100 open invites, so it fires at the default of 100
			// and never above it: 1000 turns it off. The seat check on the team page is the cap.
			invitationLimit: 1000,
			organizationHooks: {
				// A removed member no longer teaches the team's open workshops: their instructor
				// row would keep the workshop plan and the team's private course. Before, not
				// after: a failure here keeps the membership, so the admin can retry.
				beforeRemoveMember: async ({ member: m, organization: o }) => {
					await leaveTeamWorkshops(m.userId, o.id);
				}
			}
		}),
		admin(),
		sveltekitCookies(getRequestEvent) // must stay last
	]
});

export type Session = typeof auth.$Infer.Session;

/** A member who leaves a team stops teaching its open workshops. Leaving runs no hook. */
export function leaveTeamWorkshops(userId: string, orgId: string) {
	return db.delete(workshopMember).where(
		and(
			eq(workshopMember.userId, userId),
			eq(workshopMember.role, 'instructor'),
			inArray(
				workshopMember.workshopId,
				db
					.select({ id: workshop.id })
					.from(workshop)
					.where(and(eq(workshop.organizationId, orgId), isNull(workshop.endedAt)))
			)
		)
	);
}

/** How recent a sign-in must be to add a passkey or delete an account without a password or code. */
export const FRESH_SIGN_IN = 10 * 60_000;

const CODE_FAILS = 10;
const CODE_LOCK_MS = 15 * 60_000;

/** The hooks' session check fails closed: no session, no code check skipped. */
async function sessionOrThrow(ctx: Parameters<typeof getSessionFromCtx>[0]) {
	const s = await getSessionFromCtx(ctx);
	if (!s) throw new APIError('UNAUTHORIZED', { code: 'UNAUTHORIZED', message: 'Sign in first.' });
	return s;
}

/**
 * Throws unless `code` is a current TOTP code or an unused backup code of the session's
 * user. Better Auth locks only sign-in attempts, so this keeps its own per-user limit:
 * one verification row per attempt, at most 10 within 15 minutes. The row goes in before
 * the check, so parallel requests cannot all see a low count.
 */
async function requireCode(headers: Headers | undefined, code: string, userId: string) {
	code = code.trim();
	if (!code)
		throw new APIError('BAD_REQUEST', {
			code: 'CODE_REQUIRED',
			message: 'Type a code from your authenticator app or a backup code.'
		});
	const id = `code-fail-${userId}`;
	const now = new Date();
	await db
		.delete(verification)
		.where(and(eq(verification.identifier, id), lte(verification.expiresAt, now)));
	const attempt = crypto.randomUUID();
	const forget = () => db.delete(verification).where(eq(verification.id, attempt));
	await db.insert(verification).values({
		id: attempt,
		identifier: id,
		value: userId,
		expiresAt: new Date(now.getTime() + CODE_LOCK_MS)
	});
	const [{ attempts }] = await db
		.select({ attempts: count() })
		.from(verification)
		.where(and(eq(verification.identifier, id), gt(verification.expiresAt, now)));
	if (attempts > CODE_FAILS) {
		await forget();
		throw new APIError('TOO_MANY_REQUESTS', {
			code: 'ACCOUNT_TEMPORARILY_LOCKED',
			message: 'Too many wrong codes. Wait 15 minutes, then try again.'
		});
	}
	const opts = { headers: headers ?? new Headers() };
	try {
		if (/^\d{6}$/.test(code)) await auth.api.verifyTOTP({ ...opts, body: { code } });
		else await auth.api.verifyBackupCode({ ...opts, body: { code, disableSession: true } });
	} catch (e) {
		// Only a wrong code counts; a conflict or a database error does not.
		const c = (e as { body?: { code?: string } } | null)?.body?.code;
		if (c !== 'INVALID_CODE' && c !== 'INVALID_BACKUP_CODE') await forget();
		throw e;
	}
	await db.delete(verification).where(eq(verification.identifier, id));
}

const passkeyPass = (sessionId: string) => `passkey-code-${sessionId}`;

/**
 * Checks the two-factor code for a new passkey before the browser makes the credential, and
 * lets this session ask for passkey options once in the next minute (the passkey hook above).
 */
export async function allowPasskey(headers: Headers, code: string) {
	const s = await auth.api.getSession({ headers });
	if (!s) throw new APIError('UNAUTHORIZED', { code: 'UNAUTHORIZED', message: 'Sign in first.' });
	await requireCode(headers, code, s.user.id);
	// One pass per session, and older ones of this user go: unused passes do not pile up.
	await db
		.delete(verification)
		.where(
			and(eq(verification.value, s.user.id), like(verification.identifier, 'passkey-code-%'))
		);
	await db.insert(verification).values({
		id: crypto.randomUUID(),
		identifier: passkeyPass(s.session.id),
		value: s.user.id,
		expiresAt: new Date(Date.now() + 60_000)
	});
}

/** Two-factor's "trust this browser" records: verification rows keyed by user id. */
export async function forgetTrustedBrowsers(userId: string) {
	await db
		.delete(verification)
		.where(
			and(eq(verification.value, userId), like(verification.identifier, 'trust-device-%'))
		);
}
