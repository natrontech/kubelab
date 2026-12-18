import {
	ORIGIN,
	BETTER_AUTH_SECRET,
	GITHUB_CLIENT_ID,
	GITHUB_CLIENT_SECRET,
	GOOGLE_CLIENT_ID,
	GOOGLE_CLIENT_SECRET,
	ADMIN_EMAILS
} from '$app/env/private';
import { dev } from '$app/env';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError, createAuthMiddleware, getOAuthState, getSessionFromCtx } from 'better-auth/api';
import { admin, emailOTP, jwt, magicLink, organization } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { mcp } from '@better-auth/mcp';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';
import { codeBlock, layout, mailError, send } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { welcome } from '#lib/server/mail-jobs.ts';
import { emailChanged } from '#lib/server/email-change.ts';
import { isDisposable } from '#lib/server/disposable.ts';
import { recordReferral, REF_COOKIE, SEEN_COOKIE, seenWith } from '#lib/server/referral.ts';
import { refusedSession } from '#lib/mfa.ts';
import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { supportMessage, workshop, workshopMember } from '#lib/server/db/schema.ts';
import { account, passkey as passkeys, session, user } from '#lib/server/db/auth.schema.ts';
import { ipAddress } from '#lib/server/client-ip.ts';
import { DAY, client, forgive, inbox, over, wait } from '#lib/server/limit.ts';
import { MCP_RESOURCE, REGISTER, claudeCallback, mcpOAuth } from '#lib/server/mcp/oauth.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/paraglide/runtime.js';

// Sign-in and confirm mails to one inbox: at most 5 an hour per network and 30
// in all. Better Auth limits per address (IPv6 per /64), which a host with many
// addresses walks around to flood an inbox and spend the sender's reputation. A cap on
// the inbox alone would let anyone silence a victim's own sign-in mail with 5 requests.
const mailable = (email: string) => {
	const key = `auth-mail:${inbox(email)}`;
	return wait(`${key}:${client(getRequestEvent())}`, 5) === 0 && wait(key, 30) === 0;
};
// A new code resets its 3 tries, so the guesses on one inbox need their own cap. It counts
// every try and forgives a right one: only wrong codes add up, from any network.
const guesses = (email: string) => `auth-guess:${inbox(email)}`;

// A mail goes out in the language the user signed up in (user.locale, ADR 0013). The
// /api/auth URLs that send most mails carry no /de, so the request cannot tell.
const lang = (u: object | null | undefined): Locale =>
	u && 'locale' in u && u.locale === 'de' ? 'de' : 'en';

// Passkeys are bound to the public host, so dev, kind and prod each get their own.
const site = new URL(ORIGIN);

const social: Record<string, { clientId: string; clientSecret: string }> = {};
if (GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET)
	social.github = { clientId: GITHUB_CLIENT_ID, clientSecret: GITHUB_CLIENT_SECRET };
if (GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET)
	social.google = { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET };
export const socialProviders = Object.keys(social);

// Wrong guesses one email code takes.
const TRIES = 3;

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'pg' }),
	// Sign-up goes through our form action (ALTCHA, disposable-mail block). Nobody has a
	// password (ADR 0011), so its endpoints stay off. Email codes sign in and change the address.
	disabledPaths: [
		'/sign-up/email',
		'/sign-in/email',
		'/request-password-reset',
		'/reset-password',
		'/change-password',
		'/set-password',
		'/verify-password',
		'/admin/set-user-password',
		'/email-otp/verify-email',
		'/email-otp/check-verification-otp',
		'/email-otp/request-password-reset',
		'/forget-password/email-otp',
		'/email-otp/reset-password',
		// The JWT plugin signs MCP access tokens only (ADR 0022), never session tokens.
		'/token'
	],
	// Set by our sign-up form and a provider sign-up (databaseHooks), never by a client.
	user: { additionalFields: { locale: { type: 'string', required: false, input: false } } },
	emailVerification: {
		// A day: the default hour is short for a sign-up that waits until the evening.
		expiresIn: 86_400,
		autoSignInAfterVerification: true,
		// An address change: the account proved a mailbox before, so nothing is claimed and no
		// welcome goes out. emailChanged takes the steps of a change.
		beforeEmailVerification: async (u) => {
			if (!changes.has(getRequestEvent())) await claim(u.id);
		},
		afterEmailVerification: async (u) => {
			const change = changes.get(getRequestEvent());
			if (change) {
				changes.delete(getRequestEvent());
				forgive(guesses(u.email));
				return emailChanged(u, change.from, change.session);
			}
			await track('email_verified', u.id, { method: 'email' });
			welcome(u);
		},
		// The link opens a page with a button: mail scanners that open links must not use it up.
		// The code is a sign-in code: it confirms too, typed on the device that signed up.
		// Not awaited: a slow or failed send must not tell that an unconfirmed account exists.
		sendVerificationEmail: async ({ user, url: api }) => {
			if (!mailable(user.email)) return;
			// All confirm mails together have no cap: a cap would let one attacker close sign-up
			// for everyone. Past 100 an hour the admins get one mail an hour, with fixed text.
			// Dev and e2e sign up all the time.
			if (!dev && over('confirm-mail', 100))
				for (const to of ADMIN_EMAILS)
					void send({
						to,
						subject: 'Many sign-up mails this hour',
						text: `More than 100 confirmation mails went out within an hour. Sign-up stays open. Look at the newest accounts in ${ORIGIN}/admin/users`
					}).catch((e) => console.error('sign-up alert failed', mailError(e)));
			// At sign-up the form stored the page language just before this call.
			const locale = lang(user);
			const page = locale === 'de' ? '/de/confirm-email' : '/confirm-email';
			const url = `${ORIGIN}${page}${new URL(api).search}`;
			void auth.api
				.createVerificationOTP({ body: { email: user.email, type: 'sign-in' } })
				.then((otp) =>
					send({
						to: user.email,
						subject: m.mail_confirm_subject({}, { locale }),
						text: m.mail_confirm_text({ url, otp }, { locale }),
						html: layout(
							m.mail_confirm_title({}, { locale }),
							m.mail_confirm_body({}, { locale }),
							{ label: m.mail_confirm_button({}, { locale }), url },
							{ locale, html: codeBlock(otp, m.mail_confirm_or({}, { locale })) }
						)
					})
				)
				.catch((e) => console.error('confirm mail failed', e));
		}
	},
	socialProviders: social,
	// No trustedProviders: those would link a provider account whose email the
	// provider has not verified to the KubeLab account with that address. Email codes sign
	// in every account, so the last provider may go too.
	account: { accountLinking: { enabled: true, allowUnlinkingAll: true } },
	rateLimit: {
		enabled: true,
		window: 60,
		max: 30,
		storage: 'memory',
		customRules: { '/passkey/verify-registration': { window: 10, max: 3 } }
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
						// An email sign-up records it at confirmation (claim).
						const { cookies } = getRequestEvent();
						await recordReferral(
							u.id,
							cookies.get(REF_COOKIE),
							cookies.get(SEEN_COOKIE)
						);
						await track('email_verified', u.id, { method });
						welcome(u);
					}
				}
			},
			update: {
				// A sign-in code or link to an unconfirmed account confirms it, without
				// beforeEmailVerification. Only that update sets emailVerified on these paths.
				before: async (data, ctx) => {
					if (data.emailVerified === true && CONFIRMS.includes(ctx?.path ?? ''))
						confirming.add(getRequestEvent());
				},
				after: async (u, ctx) => {
					// A new admin proves the mailbox or a passkey again: older sessions may
					// rest on a social account alone.
					if (
						ctx?.path === '/admin/set-role' &&
						(u as { role?: string }).role === 'admin'
					)
						await ctx.context.internalAdapter.deleteUserSessions(u.id);
					if (confirming.delete(getRequestEvent())) {
						await claim(u.id);
						await track('email_verified', u.id, { method: 'email' });
						welcome(u);
					}
				}
			}
		},
		account: {
			create: {
				// A refused social sign-in must not leave its provider linked either.
				before: async (a, ctx) => {
					if (!ctx?.path || !/^\/(callback\/|sign-in\/social)/.test(ctx.path)) return;
					if (await refused(ctx.path, a.userId)) return false;
				}
			}
		},
		session: {
			create: {
				// Redirect flows (email link, social) land on /login?error=... when refused;
				// the email code form gets a clear error instead.
				before: async (s, ctx) => {
					if (!ctx?.path || !(await refused(ctx.path, s.userId))) return;
					if (ctx.path === '/sign-in/email-otp')
						throw new APIError('FORBIDDEN', {
							code: 'ADMIN_PASSKEY',
							message: 'Admins sign in with their passkey.'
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
			// Only Claude connects to the admin MCP (ADR 0022).
			if (ctx.path === '/oauth2/register') {
				const uris: unknown = ctx.body?.redirect_uris;
				if (!Array.isArray(uris) || !uris.length || !uris.every(claudeCallback))
					throw new APIError('BAD_REQUEST', {
						error: 'invalid_redirect_uri',
						error_description: 'Only Claude can connect.'
					});
				// Strangers register: drop every field Claude does not need, logout URIs included.
				for (const k of Object.keys(ctx.body))
					if (!REGISTER.includes(k)) delete ctx.body[k];
				if (typeof ctx.body.client_name === 'string')
					ctx.body.client_name = ctx.body.client_name.slice(0, 100);
			}
			// A link to authorize must never mint a code without the consent page (ADR 0022). Only
			// requests from outside: the consent itself reruns authorize in-process, without one.
			if (ctx.path === '/oauth2/authorize' && ctx.request) {
				// Without a resource the token has no audience: it must name the MCP endpoint.
				// The same parameters the library reads: the body for a POST, else the query.
				const params = ctx.request.method === 'POST' ? ctx.body : ctx.query;
				const target = [params?.resource].flat();
				if (target.length !== 1 || target[0] !== MCP_RESOURCE)
					throw new APIError('BAD_REQUEST', {
						error: 'invalid_target',
						error_description: `The resource must be ${MCP_RESOURCE}.`
					});
				return {
					context: {
						query: { ...ctx.query, prompt: 'consent' },
						...(ctx.body && { body: { ...ctx.body, prompt: 'consent' } })
					}
				};
			}
			if (ctx.path === '/email-otp/send-verification-otp') {
				// Only sign-in codes are mailed. Other types would spend the cap unnoticed.
				if (ctx.body?.type !== 'sign-in')
					throw new APIError('BAD_REQUEST', {
						code: 'SIGN_IN_CODES_ONLY',
						message: 'Only sign-in codes are sent.'
					});
				// The mail cap before the code exists: a code that is never mailed still takes 3 guesses.
				if (!mailable(String(ctx.body?.email ?? '')))
					throw new APIError('TOO_MANY_REQUESTS', {
						code: 'TOO_MANY_CODES',
						message: 'Too many codes for this address. Try again in an hour.'
					});
			}
			if (
				ctx.path === '/sign-in/email-otp' &&
				wait(guesses(String(ctx.body?.email ?? '')), 10)
			)
				throw new APIError('TOO_MANY_REQUESTS', {
					code: 'TOO_MANY_CODES',
					message: 'Too many wrong codes for this address. Try again in an hour.'
				});
			// The mailbox is the root of the account (ADR 0011): moving it needs what adding a
			// passkey needs, a recent sign-in, and the caps every sign-in mail has.
			if (ctx.path === '/email-otp/request-email-change') {
				const s = await sessionOrThrow(ctx);
				const to = String(ctx.body?.newEmail ?? '').toLowerCase();
				// ADMIN_EMAILS grants the role by address at sign-up: an admin's address moves only
				// through another admin. An unproven address is not the account's to give up.
				if (
					(s.user as { role?: string }).role === 'admin' ||
					(s.session as { impersonatedBy?: string | null }).impersonatedBy ||
					!s.user.emailVerified
				)
					throw new APIError('FORBIDDEN', {
						code: 'EMAIL_CHANGE_REFUSED',
						message:
							'This account cannot change its address here. Write to support@kubelab.ch.'
					});
				if (Date.now() - new Date(s.session.createdAt).getTime() > FRESH_SIGN_IN)
					throw new APIError('FORBIDDEN', {
						code: 'SESSION_NOT_FRESH',
						message:
							'Sign out and sign in again, then change your email within 10 minutes.'
					});
				if (isDisposable(to))
					throw new APIError('BAD_REQUEST', {
						code: 'DISPOSABLE_EMAIL',
						message:
							'Use an address you keep. Throwaway inboxes cannot sign in to KubeLab.'
					});
				// These codes go to addresses without an account. Per account and per network, so
				// one session cannot mail random addresses and spend the sender's reputation. In
				// process, auth.api calls skip Better Auth's own limits.
				const net = client(getRequestEvent());
				if (
					wait(`email-change:${s.user.id}`, 5) ||
					wait(`email-change-day:${s.user.id}`, 10, DAY) ||
					wait(`email-change-net:${net}`, 10) ||
					!mailable(to)
				)
					throw new APIError('TOO_MANY_REQUESTS', {
						code: 'TOO_MANY_CODES',
						message: 'Too many codes. Try again later.'
					});
			}
			// A new code resets its 3 tries, as on sign-in. The old address and this session
			// are kept for the steps after the change.
			if (ctx.path === '/email-otp/change-email') {
				const s = await sessionOrThrow(ctx);
				const to = String(ctx.body?.newEmail ?? '').toLowerCase();
				if (wait(guesses(to), 10))
					throw new APIError('TOO_MANY_REQUESTS', {
						code: 'TOO_MANY_CODES',
						message: 'Too many wrong codes for this address. Try again in an hour.'
					});
				// A taken address gets no code, so every guess at it answers INVALID_OTP. A free one
				// would end in OTP_EXPIRED or TOO_MANY_ATTEMPTS (403) and tell the two apart: without
				// a usable code, the answer is the same. Better Auth's identifier (email-otp utils):
				// if it ever changes, every change fails here, and the e2e with it.
				const v = await ctx.context.internalAdapter.findVerificationValue(
					`change-email-otp-${s.user.id}:${to}`
				);
				// APIError.from as Better Auth throws it: the body's key order matches too.
				if (!v || v.expiresAt < new Date() || Number(v.value.split(':').pop()) >= TRIES)
					throw APIError.from('BAD_REQUEST', {
						code: 'INVALID_OTP',
						message: 'Invalid OTP'
					});
				changes.set(getRequestEvent(), { from: s.user.email, session: s.session.id });
			}
			// A passkey signs in on its own, so a stolen session alone must not add one: it
			// needs a recent sign-in, as account delete does. Checked before the options: once
			// the browser has created the credential, a refusal leaves a passkey in the
			// learner's manager that we never stored.
			if (
				ctx.path === '/passkey/verify-registration' ||
				ctx.path === '/passkey/generate-register-options'
			) {
				const s = await sessionOrThrow(ctx);
				if (Date.now() - new Date(s.session.createdAt).getTime() > FRESH_SIGN_IN)
					throw new APIError('FORBIDDEN', {
						// Better Auth's own code for this: the security page already explains it.
						code: 'SESSION_NOT_FRESH',
						message:
							'Sign out and sign in again, then add the passkey within 10 minutes.'
					});
			}
			// An admin without a passkey loses /admin and signs in by email again.
			if (ctx.path === '/passkey/delete-passkey') {
				const s = await sessionOrThrow(ctx);
				if (
					(s.user as { role?: string }).role === 'admin' &&
					(await db.$count(passkeys, eq(passkeys.userId, s.user.id))) < 2
				)
					throw new APIError('FORBIDDEN', {
						code: 'ADMIN_KEEPS_PASSKEY',
						message: 'Admins keep at least one passkey. Add another one first.'
					});
			}
		}),
		// An admin's passkey ends the admin's other sessions: they proved only the mailbox.
		after: createAuthMiddleware(async (ctx) => {
			// A new session spends the invite of this browser (recordReferral ran before, or the
			// account exists already). The browser now knows the account: an invite between its
			// accounts pays nothing. Here, not in databaseHooks: a cookie set on the SvelteKit event
			// never reaches the response of an /api/auth route.
			const signed = ctx.context.newSession;
			if (signed && !(signed.session as { impersonatedBy?: string | null }).impersonatedBy) {
				const secure = site.protocol === 'https:';
				ctx.setCookie(REF_COOKIE, '', { path: '/', maxAge: 0, secure });
				// Max-Age over 400 days throws, and a throw here fails every sign-in.
				ctx.setCookie(
					SEEN_COOKIE,
					seenWith(ctx.getCookie(SEEN_COOKIE) ?? undefined, signed.user.id),
					{ path: '/', httpOnly: true, sameSite: 'lax', maxAge: 365 * 86_400, secure }
				);
			}
			if (ctx.path === '/sign-in/email-otp' && ctx.context.newSession)
				forgive(guesses(String(ctx.body?.email ?? '')));
			if (ctx.path !== '/passkey/verify-registration') return;
			const s = await getSessionFromCtx(ctx);
			if ((s?.user as { role?: string } | undefined)?.role !== 'admin') return;
			await db
				.delete(session)
				.where(and(eq(session.userId, s!.user.id), ne(session.id, s!.session.id)));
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
			allowedAttempts: TRIES,
			storeOTP: 'hashed',
			// A code to the new address only. One to the old address too would lock out the
			// learner whose old mailbox is gone; the notice to it covers a stolen session.
			changeEmail: { enabled: true },
			// Per IP: a class behind one NAT signs in at once. Guessing is bounded per address:
			// a code allows 3 tries, and an address gets at most 30 codes an hour (hooks.before).
			rateLimit: { window: 60, max: 30 },
			// Not awaited: a known address must answer as fast as an unknown one.
			sendVerificationOTP: async ({ email, otp, type }, ctx) => {
				// The new address has no account yet: the mail speaks the learner's language.
				if (type === 'change-email') {
					const locale = lang(ctx?.context.session?.user);
					void send({
						to: email,
						subject: m.mail_change_subject({ otp }, { locale }),
						text: m.mail_change_text({ otp }, { locale }),
						html: layout(
							m.mail_change_title({}, { locale }),
							m.mail_change_body({}, { locale }),
							undefined,
							{ locale, html: codeBlock(otp) }
						)
					}).catch((e) => console.error('email change code mail failed', mailError(e)));
					return;
				}
				if (type !== 'sign-in') return;
				void (async () => {
					const { internalAdapter } = await auth.$context;
					const locale = lang((await internalAdapter.findUserByEmail(email))?.user);
					await send({
						to: email,
						subject: m.mail_code_subject({ otp }, { locale }),
						text: m.mail_code_text({ otp }, { locale }),
						html: layout(
							m.mail_code_title({}, { locale }),
							m.mail_code_body({}, { locale }),
							undefined,
							{ locale, html: codeBlock(otp) }
						)
					});
				})().catch((e) => console.error('sign-in code mail failed', e));
			}
		}),
		passkey({
			rpID: site.hostname,
			rpName: 'KubeLab',
			origin: site.origin,
			// Discoverable and user-verified: the passkey alone signs in, and the device
			// checks a fingerprint, face or PIN.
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
		jwt({ disableSettingJwtHeader: true }),
		mcp(mcpOAuth),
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

/** How recent a sign-in must be to add a passkey, change the address or delete the account. */
export const FRESH_SIGN_IN = 10 * 60_000;

/** The hooks' session check fails closed: no session, no check skipped. */
async function sessionOrThrow(ctx: Parameters<typeof getSessionFromCtx>[0]) {
	const s = await getSessionFromCtx(ctx);
	if (!s) throw new APIError('UNAUTHORIZED', { code: 'UNAUTHORIZED', message: 'Sign in first.' });
	return s;
}

export const hasPasskey = async (userId: string) =>
	(await db.$count(passkeys, eq(passkeys.userId, userId))) > 0;

/** Admins reach /admin and site-admin power only with a passkey (ADR 0011). */
export const needsPasskey = async (u: { id: string; role?: string | null }) =>
	u.role === 'admin' && !(await hasPasskey(u.id));

/** Whether the session hook refuses this user on this auth path (mfa.ts). */
async function refused(path: string, userId: string) {
	const [u] = await db.select({ role: user.role }).from(user).where(eq(user.id, userId));
	return !!u && !!refusedSession(path, { role: u.role, passkey: await hasPasskey(userId) });
}

// An address change under way in this request: the old address and the session that asked.
const changes = new WeakMap<object, { from: string; session: string }>();

// Sign-in paths that confirm an unconfirmed address (databaseHooks.user.update).
const CONFIRMS = ['/sign-in/email-otp', '/magic-link/verify'];
const confirming = new WeakSet<object>();

/**
 * The owner confirmed the address. Whatever reached the account before is unproven, as
 * anyone can sign up with someone else's address: a provider account, a passkey,
 * sessions, Help panel threads (their replies would now reach the owner). They go, and the
 * invite of this browser counts.
 */
async function claim(userId: string) {
	const { cookies } = getRequestEvent();
	await recordReferral(userId, cookies.get(REF_COOKIE), cookies.get(SEEN_COOKIE));
	await db.delete(account).where(eq(account.userId, userId));
	await db.delete(passkeys).where(eq(passkeys.userId, userId));
	await db.delete(session).where(eq(session.userId, userId));
	await db
		.delete(supportMessage)
		.where(and(eq(supportMessage.userId, userId), eq(supportMessage.source, 'app')));
}
