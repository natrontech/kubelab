import { createAuthClient } from 'better-auth/svelte';
import {
	magicLinkClient,
	organizationClient,
	adminClient,
	emailOTPClient,
	twoFactorClient
} from 'better-auth/client/plugins';
import { passkeyClient } from '@better-auth/passkey/client';

export const authClient = createAuthClient({
	plugins: [
		magicLinkClient(),
		emailOTPClient(),
		twoFactorClient(),
		passkeyClient(),
		organizationClient(),
		adminClient()
	]
});
