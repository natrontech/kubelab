import { error, redirect } from '@sveltejs/kit';
import { verifyOAuthQueryParams } from '@better-auth/oauth-provider';
import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { BETTER_AUTH_SECRET, ORIGIN } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { oauthClient } from '#lib/server/db/schema.ts';
import { FRESH_SIGN_IN, auth } from '#lib/server/auth.ts';
import { requireAdmin } from '#lib/server/admin.ts';
import { audit } from '#lib/server/events.ts';
import { withNext } from '#lib/next.ts';
import { ACT_SCOPES, claudeCallback } from '#lib/server/mcp/oauth.ts';

// Claude's connector lands here to sign in and to ask for consent (ADR 0022). /admin needs an
// admin with a passkey (hooks.server.ts), so nobody else gets this far. The query is signed.
// A grant outlives the session (refresh tokens survive sign-out), so a stolen cookie alone must not
// be enough: as for deleting an account, the sign-in must be recent.
const fresh = (locals: App.Locals) =>
	Date.now() - new Date(locals.session!.createdAt).getTime() < FRESH_SIGN_IN;

async function request(query: string) {
	const q = new URLSearchParams(query);
	const clientId = q.get('client_id');
	if (!clientId || !(await verifyOAuthQueryParams(query, BETTER_AUTH_SECRET)))
		error(400, 'This link expired or is broken. Start connecting again from Claude.');
	const [c] = await db
		.select({ name: oauthClient.name, disabled: oauthClient.disabled })
		.from(oauthClient)
		.where(eq(oauthClient.clientId, clientId));
	if (!c || c.disabled)
		error(400, 'This client is not registered. Start connecting again from Claude.');
	// Without redirect_uri the client's only registered one applies.
	const back = URL.parse(q.get('redirect_uri') ?? '');
	return {
		clientId,
		name: c.name,
		// Registration accepts Claude's callbacks only (auth.ts).
		to: !back
			? 'Claude'
			: back.protocol === 'https:'
				? back.host
				: 'Claude Code on this computer',
		scopes: (q.get('scope') ?? '').split(' ').filter(Boolean)
	};
}

export const load = async ({ locals, url }) => {
	requireAdmin(locals);
	const query = url.search.slice(1);
	return { query, fresh: fresh(locals), ...(await request(query)) };
};

async function decide(locals: App.Locals, req: Request, accept: boolean) {
	const u = requireAdmin(locals);
	const f = await req.formData();
	const query = String(f.get('query') ?? '');
	const { clientId, scopes } = await request(query);
	if (accept && !fresh(locals))
		error(403, 'Sign in again on this page, then allow within 10 minutes.');
	// Read access by default. An act scope only when Claude asked for it and the admin ticked it.
	const ticked = f.getAll('act').map(String);
	const granted = scopes.filter((s) => !ACT_SCOPES.includes(s) || ticked.includes(s));
	await audit(accept ? 'admin_mcp_connect' : 'admin_mcp_deny', u.id, {
		client: clientId,
		...(accept && { scopes: granted })
	});
	let url: string;
	try {
		({ url } = await auth.api.oauth2Consent({
			// Deny sends no scope: an empty one would fail as not requested.
			body: { accept, oauth_query: query, ...(accept && { scope: granted.join(' ') }) },
			headers: req.headers
		}));
	} catch (e) {
		if (e instanceof APIError) error(400, e.body?.message ?? 'Claude could not be connected.');
		throw e;
	}
	// Back to Claude with a code (or access_denied). A plain form post, no enhance: it leaves the site.
	const to = new URL(url, ORIGIN);
	redirect(303, to.href, { external: claudeCallback(`${to.origin}${to.pathname}`) });
}

export const actions = {
	allow: ({ locals, request }) => decide(locals, request, true),
	deny: ({ locals, request }) => decide(locals, request, false),
	// A stale sign-in: sign out, and the sign-in page returns to this same request.
	reauth: async ({ locals, request }) => {
		requireAdmin(locals);
		const query = String((await request.formData()).get('query') ?? '');
		await auth.api.signOut({ headers: request.headers });
		redirect(303, withNext('/login', `/admin/connect?${query}`));
	}
};
