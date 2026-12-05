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
import { APIError } from 'better-auth/api';
import { admin, emailOTP, magicLink, organization, twoFactor } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';
import { send, layout } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';
import { oneFactorPath } from '#lib/mfa.ts';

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
				}
			}
		},
		session: {
			create: {
				// With two-factor on, a one-factor path gets no session. Redirect flows
				// (email link, social) then land on /login?error=...; the email code
				// form is JSON, so it gets a clear error instead.
				before: async (s, ctx) => {
					if (!ctx || !oneFactorPath(ctx.path)) return;
					const u = await ctx.context.internalAdapter.findUserById(s.userId);
					if (!(u as { twoFactorEnabled?: boolean } | null)?.twoFactorEnabled) return;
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
	plugins: [
		magicLink({
			disableSignUp: true,
			sendMagicLink: async ({ email, url }) => {
				await send({
					to: email,
					subject: 'Your KubeLab sign-in link',
					text: `Sign in to KubeLab: ${url}\n\nThe link expires in 5 minutes.`,
					html: layout(
						'Sign in to KubeLab',
						'The link expires in 5 minutes and works once.',
						{ label: 'Sign in', url }
					)
				});
			}
		}),
		emailOTP({
			disableSignUp: true,
			otpLength: 6,
			expiresIn: 300,
			allowedAttempts: 3,
			storeOTP: 'hashed',
			rateLimit: { window: 60, max: 3 },
			sendVerificationOTP: async ({ email, otp, type }) => {
				if (type !== 'sign-in') return;
				await send({
					to: email,
					subject: `${otp} is your KubeLab sign-in code`,
					text: `Your KubeLab sign-in code: ${otp}\n\nIt expires in 5 minutes. If you did not ask for it, ignore this mail.`,
					html: layout(
						`Your sign-in code: ${otp}`,
						'Type this code on the sign-in page. It expires in 5 minutes and works once. If you did not ask for it, ignore this mail.'
					)
				});
			}
		}),
		// Turning it on or off needs the password, so passwordless accounts set
		// one first. Ten backup codes by default.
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
