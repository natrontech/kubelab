// The admin MCP's OAuth side (ADR 0022): Claude registers itself, an admin with a passkey
// consents on /admin/connect, and every token and every call checks that admin again.
import type { McpOptions } from '@better-auth/mcp';
import { APIError } from 'better-auth/api';
import { sql } from 'drizzle-orm';
import { ORIGIN } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';

/** The endpoint, and the audience of every token it accepts. */
export const MCP_RESOURCE = `${new URL(ORIGIN).origin}/api/mcp`;
export const MCP_SCOPES = ['admin:read'];
/** Opt-in on the consent page: support replies and account fixes, and the fleet's kill switch. */
export const ACT_SCOPES = ['support', 'admin:act'];

// Claude's web and desktop apps, and Claude Code's loopback callback on any port.
const CALLBACKS = [
	'https://claude.ai/api/mcp/auth_callback',
	'https://claude.com/api/mcp/auth_callback'
];

/**
 * The registration fields we keep. auth.ts drops every other one before Better Auth sees it.
 * No `scope`: a client gets every scope, and the consent page grants what the admin ticks.
 */
export const REGISTER = [
	'client_name',
	'redirect_uris',
	'grant_types',
	'response_types',
	'token_endpoint_auth_method'
];

/** Only Claude connects: a client that sends the code elsewhere could phish an admin's consent. */
export const claudeCallback = (uri: unknown) =>
	typeof uri === 'string' &&
	(CALLBACKS.includes(uri) ||
		/^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?\/callback$/.test(uri));

/**
 * The admin behind a token, if the connector may still act for them: role admin, not
 * suspended, a passkey, and, with a client, the consent that Revoke deletes.
 */
export async function mcpAdmin(userId: string, clientId?: string) {
	// With a client: its consent must exist, and `scopes` are the ones it still grants.
	const consent = clientId
		? sql`(select coalesce(array_agg(distinct s), '{}') from oauth_consent c, unnest(c.scopes) s
				where c.user_id = u.id and c.client_id = ${clientId})`
		: sql`null`;
	const [u] = await db.execute<{ id: string; name: string; scopes: string[] | null }>(sql`
		select * from (select u.id, u.name, ${consent} as scopes from "user" u
			where u.id = ${userId} and u.role = 'admin' and u.banned is not true
				and exists (select 1 from passkey p where p.user_id = u.id)) a
		where ${clientId ? sql`cardinality(a.scopes) > 0` : sql`true`}`);
	return u ?? null;
}

/**
 * Deletes clients that no admin ever allowed, a day after registration. Anyone may register
 * one, so they would pile up. A revoked client stays: Claude may still hold its client ID, and
 * authorize with an unknown ID ends on an error page instead of back in Claude.
 */
export async function unusedClients(now = new Date()) {
	const gone = await db.execute(sql`delete from oauth_client c
		where c.created_at < ${new Date(now.getTime() - 86_400_000).toISOString()}
			and not exists (select 1 from oauth_consent k where k.client_id = c.client_id)
			and not exists (select 1 from event e
				where e.name = 'admin_mcp_connect' and e.props->>'client' = c.client_id)
		returning 1`);
	return gone.length;
}

export const mcpOAuth = {
	// /admin needs an admin with a passkey (hooks.server.ts): it signs in, then asks for consent.
	loginPage: '/admin/connect',
	consentPage: '/admin/connect',
	resource: MCP_RESOURCE,
	scopes: [...MCP_SCOPES, ...ACT_SCOPES, 'offline_access'],
	// No client_credentials: every token belongs to an admin.
	grantTypes: ['authorization_code', 'refresh_token'],
	allowDynamicClientRegistration: true,
	allowUnauthenticatedClientRegistration: true,
	// Claude Code registers a loopback callback without saying it is a native client.
	clientRegistrationDefaultApplicationType: 'infer',
	accessTokenExpiresIn: 15 * 60,
	refreshTokenExpiresIn: 7 * 86_400,
	// No client management with a session: clients come from registration only.
	clientPrivileges: () => false,
	// Runs for the code exchange and every refresh: a former admin gets no new token.
	customAccessTokenClaims: async ({ user }) => {
		if (!user || !(await mcpAdmin(user.id)))
			throw new APIError('FORBIDDEN', {
				error: 'access_denied',
				error_description: 'Only admins with a passkey can connect.'
			});
		return {};
	}
} satisfies McpOptions;
