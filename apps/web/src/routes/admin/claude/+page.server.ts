import { fail } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { oauthAccessToken, oauthConsent, oauthRefreshToken } from '#lib/server/db/schema.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import { MCP_RESOURCE } from '#lib/server/mcp/oauth.ts';

type Client = {
	clientId: string;
	name: string | null;
	userId: string;
	admin: string;
	since: number;
	lastUsed: number | null;
};

// Every Claude client an admin allowed (ADR 0022). Any admin may revoke any of them: a lost laptop
// should not wait for its owner.
export const load = async ({ locals }) => {
	requireAdmin(locals);
	const clients = await db.execute<Client>(sql`
		select k.client_id as "clientId", c.name, k.user_id as "userId", u.name as admin,
			(extract(epoch from k.created_at) * 1000)::float8 as since,
			(extract(epoch from (select max(e.created_at) from event e
				where e.user_id = k.user_id and e.name = 'admin_mcp_call'
					and e.props->>'client' = k.client_id)) * 1000)::float8 as "lastUsed"
		from oauth_consent k
		join oauth_client c on c.client_id = k.client_id
		join "user" u on u.id = k.user_id
		order by k.created_at desc
		limit 200`);
	return { url: MCP_RESOURCE, clients: [...clients] };
};

export const actions = {
	// /api/mcp checks the consent on every call, so deleting it stops a live access token at once.
	revoke: async ({ locals, request }) => {
		const me = requireAdmin(locals);
		const form = await request.formData();
		const client = String(form.get('client') ?? '');
		const user = String(form.get('user') ?? '');
		const gone = await db.transaction(async (tx) => {
			await tx
				.delete(oauthRefreshToken)
				.where(
					and(eq(oauthRefreshToken.clientId, client), eq(oauthRefreshToken.userId, user))
				);
			await tx
				.delete(oauthAccessToken)
				.where(
					and(eq(oauthAccessToken.clientId, client), eq(oauthAccessToken.userId, user))
				);
			return tx
				.delete(oauthConsent)
				.where(and(eq(oauthConsent.clientId, client), eq(oauthConsent.userId, user)))
				.returning({ id: oauthConsent.id });
		});
		if (!gone.length) return fail(404, { error: 'This connection was already revoked.' });
		await audit('admin_mcp_revoke', me.id, { client, user });
		return { revoked: true };
	}
};
