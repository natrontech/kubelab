// Mirror of the plugin list in src/lib/server/auth.ts, without SvelteKit
// imports, so the Better Auth CLI can generate auth.schema.ts.
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, emailOTP, magicLink, organization, twoFactor } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';

export const auth = betterAuth({
	database: drizzleAdapter({} as never, { provider: 'pg' }),
	emailAndPassword: { enabled: true },
	user: { additionalFields: { locale: { type: 'string', required: false, input: false } } },
	plugins: [
		magicLink({ sendMagicLink: async () => {} }),
		emailOTP({ sendVerificationOTP: async () => {} }),
		twoFactor(),
		passkey(),
		organization(),
		admin()
	]
});
