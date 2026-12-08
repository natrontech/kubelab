// Mirror of the plugin list in src/lib/server/auth.ts, without SvelteKit
// imports, so the Better Auth CLI can generate auth.schema.ts.
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, emailOTP, jwt, magicLink, organization } from 'better-auth/plugins';
import { passkey } from '@better-auth/passkey';
import { mcp } from '@better-auth/mcp';

export const auth = betterAuth({
	baseURL: 'http://localhost',
	database: drizzleAdapter({} as never, { provider: 'pg' }),
	user: { additionalFields: { locale: { type: 'string', required: false, input: false } } },
	plugins: [
		magicLink({ sendMagicLink: async () => {} }),
		emailOTP({ sendVerificationOTP: async () => {} }),
		passkey(),
		organization(),
		admin(),
		jwt(),
		mcp({ loginPage: '/', consentPage: '/', resource: 'http://localhost/api/mcp' })
	]
});
