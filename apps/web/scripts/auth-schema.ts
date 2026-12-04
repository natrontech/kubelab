// Mirror of the plugin list in src/lib/server/auth.ts, without SvelteKit
// imports, so the Better Auth CLI can generate auth.schema.ts.
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, magicLink, organization } from 'better-auth/plugins';

export const auth = betterAuth({
	database: drizzleAdapter({} as never, { provider: 'pg' }),
	emailAndPassword: { enabled: true },
	plugins: [magicLink({ sendMagicLink: async () => {} }), organization(), admin()]
});
