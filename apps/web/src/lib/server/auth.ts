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
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { admin, emailOTP, magicLink, organization, twoFactor } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';
import { send, layout } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { welcome } from '#lib/server/mail-jobs.ts';
import { needsTwoFactorSetup, refusedSession, type Who } from '#lib/mfa.ts';
import { and, eq, like } from 'drizzle-orm';
import { verification } from '#lib/server/db/auth.schema.ts';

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
	emailAndPassword: {
		enabled: true,
		requireEmailVerification: true,
		minPasswordLength: 10,
		revokeSessionsOnPasswordReset: true,
		sendResetPassword: async ({ user, url }) => {
			await send({
				to: user.email,
				subject: 'Reset your KubeLab password',
				text: `Reset your password: ${url}\n\nIf you did not ask for this, ignore this mail.`,
				html: layout(
					'Reset your password',
					'Click the button to choose a new password. The link expires in one hour. If you did not ask for this, ignore this mail.',
					{ label: 'Reset password', url }
				)
			});
		}
	},
	emailVerification: {
		sendOnSignUp: true,
		autoSignInAfterVerification: true,
		afterEmailVerification: async (u) => welcome(u),
		sendVerificationEmail: async ({ user, url }) => {
			await send({
				to: user.email,
				subject: 'Confirm your email for KubeLab',
				text: `Confirm your email and start your first lab: ${url}`,
				html: layout(
					'Confirm your email',
					'One click and your first Kubernetes lab is ready.',
					{ label: 'Confirm email', url }
				)
			});
		}
	},
	socialProviders: social,
	account: { accountLinking: { enabled: true, trustedProviders: ['github', 'google'] } },
	rateLimit: { enabled: true, window: 60, max: 30, storage: 'memory' },
	databaseHooks: {
		user: {
			create: {
				before: async (u) => ({
					data: {
						...u,
						role: ADMIN_EMAILS.includes(u.email.toLowerCase()) ? 'admin' : 'user'
					}
				}),
				after: async (u) => {
					await track('signup', u.id, {});
					if (u.emailVerified) welcome(u); // a social provider confirmed the address
				}
			},
			update: {
				// A new second factor ends every older session and trusted browser: they
				// proved less. Better Auth creates the caller's new session right after.
				after: async (u, ctx) => {
					if (ctx?.path === '/two-factor/verify-totp') {
						await ctx.context.internalAdapter.deleteUserSessions(u.id);
						await forgetTrustedBrowsers(u.id);
					}
					if (ctx?.path === '/two-factor/disable') await forgetTrustedBrowsers(u.id);
					// A new admin proves the mailbox again: older sessions may rest on a leaked password.
					if (ctx?.path === '/admin/set-role' && needsTwoFactorSetup(u as Who)) {
						await ctx.context.internalAdapter.deleteUserSessions(u.id);
						await forgetTrustedBrowsers(u.id);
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
				}
			}
		}
	},
	hooks: {
		// Admins keep two-factor on. Everyone else turns it off with the password and a
		// current code (or a backup code), so a stolen session plus password cannot strip it.
		before: createAuthMiddleware(async (ctx) => {
			if (ctx.path !== '/two-factor/disable') return;
			const s = await getSessionFromCtx(ctx);
			if ((s?.user as Who | undefined)?.role === 'admin')
				throw new APIError('FORBIDDEN', {
					code: 'ADMIN_KEEPS_TWO_FACTOR',
					message: 'Admins keep two-factor sign-in on.'
				});
			const code = String(ctx.body?.code ?? '').trim();
			if (!code)
				throw new APIError('BAD_REQUEST', {
					code: 'CODE_REQUIRED',
					message: 'Type a code from your authenticator app or a backup code.'
				});
			const opts = { headers: ctx.headers ?? new Headers() };
			if (/^\d{6}$/.test(code)) await auth.api.verifyTOTP({ ...opts, body: { code } });
			else await auth.api.verifyBackupCode({ ...opts, body: { code, disableSession: true } });
		})
	},
	plugins: [
		magicLink({
			disableSignUp: true,
			sendMagicLink: async ({ email, url }) => {
				void send({
					to: email,
					subject: 'Your KubeLab sign-in link',
					text: `Sign in to KubeLab: ${url}\n\nThe link expires in 5 minutes.`,
					html: layout(
						'Sign in to KubeLab',
						'The link expires in 5 minutes and works once.',
						{ label: 'Sign in', url }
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
				if (type !== 'sign-in') return;
				void send({
					to: email,
					subject: `${otp} is your KubeLab sign-in code`,
					text: `Your KubeLab sign-in code: ${otp}\n\nIt expires in 5 minutes. If you did not ask for it, ignore this mail.`,
					html: layout(
						`Your sign-in code: ${otp}`,
						'Type this code on the sign-in page. It expires in 5 minutes and works once. If you did not ask for it, ignore this mail.'
					)
				}).catch((e) => console.error('sign-in code mail failed', e));
			}
		}),
		// Turning it on needs the password, so passwordless accounts set one first.
		// Turning it off needs the password and a code (hooks.before). Ten backup codes.
		twoFactor({ issuer: 'KubeLab' }),
		passkey({
			rpID: site.hostname,
			rpName: 'KubeLab',
			origin: site.origin,
			// Discoverable and user-verified: the passkey alone signs in and counts
			// as both factors.
			authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
		}),
		organization({ allowUserToCreateOrganization: true }),
		admin(),
		sveltekitCookies(getRequestEvent) // must stay last
	]
});

export type Session = typeof auth.$Infer.Session;

/** Two-factor's "trust this browser" records: verification rows keyed by user id. */
async function forgetTrustedBrowsers(userId: string) {
	await db
		.delete(verification)
		.where(
			and(eq(verification.value, userId), like(verification.identifier, 'trust-device-%'))
		);
}
