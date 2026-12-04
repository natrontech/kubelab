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
import { admin, magicLink, organization } from 'better-auth/plugins';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';
import { send, layout } from '#lib/server/email.ts';
import { track } from '#lib/server/events.ts';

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
	disabledPaths: ['/sign-up/email'],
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
		organization({ allowUserToCreateOrganization: true }),
		admin(),
		sveltekitCookies(getRequestEvent) // must stay last
	]
});

export type Session = typeof auth.$Infer.Session;
