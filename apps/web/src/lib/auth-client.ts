import { createAuthClient } from 'better-auth/svelte';
import { magicLinkClient, organizationClient, adminClient } from 'better-auth/client/plugins';

export const authClient = createAuthClient({
	plugins: [magicLinkClient(), organizationClient(), adminClient()]
});
