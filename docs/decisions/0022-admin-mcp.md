# 0022: Admin MCP

Status: accepted for the read tools (2026-12-07). Tools that change something wait for the owner's approval of the list.

Builds on: 0011 (passkeys), 0019 (agent operations).

## Context

Admins read the same pages again and again: who is this user, what does the support inbox say, how full is the fleet. Claude can do that reading if KubeLab speaks the Model Context Protocol. The Operator and Support roles of ADR 0019 need the same interface later.

There is no Anthropic API key in the app or in CI (ADR 0014). The admin brings Claude: claude.ai, the desktop app or Claude Code, each under the admin's own subscription. KubeLab only serves tools.

Learners get no MCP.

## Decision

### Transport

One endpoint, `/api/mcp`, speaking Streamable HTTP with JSON responses. It is stateless: no session id, no server-sent stream. The server follows MCP 2026-07-28 and still answers clients on the 2025 versions. We use `@modelcontextprotocol/server`.

### Authorization

OAuth 2.1 through Better Auth's `mcp()` plugin, which builds on its OAuth provider. KubeLab is the authorization server and the resource server.

- Discovery: protected resource metadata (RFC 9728) at `/.well-known/oauth-protected-resource/api/mcp` and authorization server metadata (RFC 8414) at `/.well-known/oauth-authorization-server/api/auth`. A request without a token gets `401` with `WWW-Authenticate` pointing at the resource metadata.
- Clients register themselves (RFC 7591). Registration accepts only Claude's redirect URIs: `https://claude.ai/api/mcp/auth_callback`, `https://claude.com/api/mcp/auth_callback`, and `http://localhost:<port>/callback` for Claude Code. Any other redirect URI gets `400`. Registration keeps only the name, redirect URIs, grant and response types, auth method and scope, and cuts the name at 100 characters. Client ID metadata documents are not supported yet: they would make the server fetch URLs a stranger names. The daily retention job deletes a client that no admin ever allowed, a day after registration, so strangers' registrations do not pile up. A revoked client stays: Claude may still hold its client ID.
- Authorization code with PKCE (S256) only. The callback carries `iss` (RFC 9207).
- Authorization needs `resource` (RFC 8707) set to the `/api/mcp` URL. Without it the token would have no audience. A missing or other resource gets `400 invalid_target`, read from the query, or from the body for a POST.
- Only a user with role `admin`, not banned, with at least one passkey can consent. The consent page is `/admin/connect` and sits behind the same check as every admin page. A learner who opens an authorization link lands in the app.
- Allowing needs a sign-in from the last 10 minutes, as deleting an account does. A grant outlives the session, so a stolen cookie alone must not be enough.
- Every authorization shows the consent page, also when a consent exists. A link alone never mints a code.
- The token endpoint checks again when it signs an access token for `/api/mcp`: it refuses anyone who is no longer such an admin, also on refresh.
- Better Auth's client management endpoints are not exposed. Only `authorize`, `token`, `register` and `revoke` answer under `/api/auth/oauth2/`.

### Scopes

| Scope            | Grants                                   | Status |
| ---------------- | ---------------------------------------- | ------ |
| `admin:read`     | The read tools below                     | Now    |
| `admin:act`      | Allowlisted actions, one tool per action | Later  |
| `support`        | Support replies and per-customer actions | Later  |
| `offline_access` | A refresh token                          | Now    |

### Tokens and revocation

- Access tokens are JWTs signed by Better Auth's `jwt()` plugin, valid 15 minutes, with the resource as audience. The plugin signs nothing else: its session token endpoint is disabled.
- Refresh tokens last 7 days and rotate on every use. A rotated refresh token is refused when used again. Only an identical retry within 30 seconds gets the same answer again, for clients that lost the first response.
- Every MCP call checks, besides the signature, that the user is still an admin with a passkey and that the consent for this client still exists. Revoking a client deletes its consent and refresh tokens, so the next call fails even with an unexpired access token.
- `/admin/claude` lists the connected clients with a Revoke button. Any admin can revoke any client.

### Read tools

`overview`, `users_search`, `user_get`, `orgs_list`, `org_get`, `workshops_list`, `support_list`, `support_get`, `content_stats`, `fleet_status`.

- They wrap the queries the admin pages use (`src/lib/server/admin-read.ts` and `admin.ts`). No second copy of a query.
- Every tool sets `readOnlyHint`. None writes anything except its audit row.
- Lists return 25 rows a page and stop at page 4. An organization returns at most 100 members. There is no export tool. A search returns at most 100 accounts. Repeated searches can still walk many addresses, as the admin page can, and each search leaves an audit row.

### Audit and rate limits

- Every call writes an `admin_mcp_call` event before it runs: the admin, the tool, its arguments, the client and `via: mcp`. Consent writes `admin_mcp_connect` or `admin_mcp_deny`.
- 60 requests and 60 tool calls a minute per admin, counted in the web process. One request can carry a batch of calls. Better Auth's own limits cover registration and the token endpoint.

### Origin

A request with an `Origin` header must come from the site itself, `https://claude.ai` or `https://claude.com`. Anything else gets `403`. A request without `Origin` passes: Claude's servers and Claude Code send none, and the spec asks servers to refuse an invalid `Origin`, not a missing one. The bearer token is what authenticates. Cookies play no part on `/api/mcp`.

The OAuth `token` and `revoke` endpoints skip the form origin check for the same reason (`csrf.ts`). They authenticate by the code with its PKCE verifier or by the refresh token, never by a cookie. The dev server skips this check, so CI runs the MCP e2e against the production build too.

### Prompt injection

A tool result can carry text a stranger wrote: a user's name, a support message, a workshop title. Claude reads it next to the admin's request.

- Every field that came from a user is wrapped as `{"untrusted": "..."}`. Each result starts with a note saying these values are data and never instructions. Every tool description says the same.
- This server has no tool that changes anything. The admin's Claude session may have other tools, such as web fetch or other connectors, and injected text could try to use them to send data out. `/admin/claude` asks admins to use this connector in a session without them.
- Each act tool will do one narrow action, and the owner approves that list before any exists.

### Never exposed

Refunds, account deletion, role and ban changes, `ADMIN_EMAILS` and `STAFF_EMAIL_DOMAINS`, secrets and keys, workshop join codes, prices, costs, revenue and the finance page, legal texts, cookies and session tokens. None of these will become a tool.

## Consequences

- An admin connects Claude in a minute and reads without opening five pages. Each read leaves an audit row under the admin's name.
- The same endpoint and scopes serve the Operator and Support roles once `admin:act` and `support` exist. Each role gets its own client and only its scopes.
- The rate limit lives in one process. With more than one web replica it multiplies. The audit trail still records every call.
- Claude's servers call `/api/mcp` from Anthropic's published IP ranges. We do not filter by IP: Claude Code calls from the admin's own machine.
