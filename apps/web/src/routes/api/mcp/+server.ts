// The admin MCP endpoint (ADR 0022): Streamable HTTP, OAuth bearer tokens from Claude.
import { requireMcpAuth } from '@better-auth/mcp';
import { ORIGIN } from '$app/env/private';
import { auth } from '#lib/server/auth.ts';
import { wait } from '#lib/server/limit.ts';
import { MCP_RESOURCE, MCP_SCOPES, mcpAdmin } from '#lib/server/mcp/oauth.ts';
import { mcpHandler } from '#lib/server/mcp/server.ts';

const site = new URL(ORIGIN).origin;
// Claude's servers and Claude Code send no Origin. A browser page on another site does.
const ORIGINS = [site, 'https://claude.ai', 'https://claude.com'];
const METADATA = `${site}/.well-known/oauth-protected-resource/api/mcp`;
/** Calls per admin and minute. */
const PER_MINUTE = 60;

const rpcError = (status: number, message: string, headers: Record<string, string> = {}) =>
	Response.json(
		{ jsonrpc: '2.0', error: { code: -32000, message }, id: null },
		{ status, headers }
	);

const serve = requireMcpAuth(
	auth,
	async (request, claims) => {
		const userId = String(claims.sub);
		const clientId = String(claims.azp);
		// A valid token is not enough: the admin may have lost the role or revoked this client.
		if (!(await mcpAdmin(userId, clientId)))
			return rpcError(
				401,
				'This connection was revoked, or the account is no admin with a passkey.',
				{
					'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${METADATA}"`
				}
			);
		const minutes = wait(`mcp:${userId}`, PER_MINUTE, 60_000);
		if (minutes)
			return rpcError(429, `Too many calls. Try again in ${minutes} min.`, {
				'Retry-After': String(minutes * 60)
			});
		return mcpHandler.fetch(request, {
			authInfo: { token: '', clientId, scopes: MCP_SCOPES, extra: { userId, clientId } }
		});
	},
	{
		resource: MCP_RESOURCE,
		requiredScopes: MCP_SCOPES,
		// Clients ask for the challenge's scopes: offline_access gets them a refresh token.
		challengeScopes: [...MCP_SCOPES, 'offline_access']
	}
);

// The MCP spec: refuse a request whose Origin is present and foreign (DNS rebinding).
const handle = ({ request }: { request: Request }) => {
	const origin = request.headers.get('origin');
	if (origin && !ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403 });
	return serve(request);
};

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
