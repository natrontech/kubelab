# 0022: Admin MCP

Status: accepted (2026-12-07). The read tools came first. The owner approved the support and fleet act tools the same day.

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
- Clients register themselves (RFC 7591). Registration accepts only Claude's redirect URIs: `https://claude.ai/api/mcp/auth_callback`, `https://claude.com/api/mcp/auth_callback`, and `http://localhost:<port>/callback` for Claude Code. Any other redirect URI gets `400`. Registration keeps only the name, redirect URIs, grant and response types and auth method, and cuts the name at 100 characters. Client ID metadata documents are not supported yet: they would make the server fetch URLs a stranger names. The daily retention job deletes a client that no admin ever allowed, a day after registration, so strangers' registrations do not pile up. A revoked client stays: Claude may still hold its client ID.
- Authorization code with PKCE (S256) only. The callback carries `iss` (RFC 9207).
- Authorization needs `resource` (RFC 8707) set to the `/api/mcp` URL. Without it the token would have no audience. A missing or other resource gets `400 invalid_target`, read from the query, or from the body for a POST.
- Only a user with role `admin`, not banned, with at least one passkey can consent. The consent page is `/admin/connect` and sits behind the same check as every admin page. A learner who opens an authorization link lands in the app.
- Allowing needs a sign-in from the last 10 minutes, as deleting an account does. A grant outlives the session, so a stolen cookie alone must not be enough.
- Every authorization shows the consent page, also when a consent exists. A link alone never mints a code.
- The token endpoint checks again when it signs an access token for `/api/mcp`: it refuses anyone who is no longer such an admin, also on refresh.
- Better Auth's client management endpoints are not exposed. Only `authorize`, `token`, `register` and `revoke` answer under `/api/auth/oauth2/`.

### Scopes

| Scope            | Grants                      | Status |
| ---------------- | --------------------------- | ------ |
| `admin:read`     | The read tools below        | Now    |
| `support`        | The support act tools below | Now    |
| `admin:act`      | The fleet act tools below   | Now    |
| `offline_access` | A refresh token             | Now    |

A client registers without a scope list, so it may ask for every scope, and Claude does. The consent page grants `admin:read`, and `support` or `admin:act` only when the admin ticks it. A client the admin allowed to read never sees an act tool: refresh cannot widen a grant. Every call cuts the token's scopes to what the consent still grants, so reconnecting with less takes effect at once.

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

### Act tools

Each runs through the same code as the admin pages (`src/lib/server/admin-act.ts`, and `moderation.ts` for stopping a lab) and with the same checks. The support tools and the kill switch are actions an admin page already offers. The pool and sweep tools are new; `/admin/fleet` shows every warm minimum Claude set, with a button back to the default.

| Tool                       | Scope       | Does                                                                              | Hints                   |
| -------------------------- | ----------- | --------------------------------------------------------------------------------- | ----------------------- |
| `support_set_status`       | `support`   | Sets a support mail to new, answered, escalated or closed                         | idempotent              |
| `support_draft_reply`      | `support`   | Saves a reply draft on a support mail, replacing an earlier one. It sends nothing | destructive, idempotent |
| `user_resend_verification` | `support`   | Mails the email confirmation link again, at most 5 an hour per address            | open world              |
| `user_add_hours`           | `support`   | Adds 1 to 20 lab hours for this month, at most 60 a month per account             |                         |
| `lab_stop`                 | `support`   | Stops one learner's running lab, saving it like a normal stop                     | destructive, idempotent |
| `fleet_pause`              | `admin:act` | The kill switch: no new lab machines start                                        | destructive, idempotent |
| `fleet_resume`             | `admin:act` | Turns the kill switch off                                                         | idempotent              |
| `pool_scale`               | `admin:act` | Sets how many idle VMs of one size stay warm, or back to the default              | idempotent              |
| `fleet_sweep_orphans`      | `admin:act` | Asks the orchestrator to delete servers no VM record owns, now                    | destructive, idempotent |

- A draft of a mail message shows on `/admin/support` with an "Open in your mail app" link to the From address, marked as unverified. The link exists only for one plain address. The admin reads the draft and sends it from their own mail app. The tool tells Claude to put only data about the sender's own account in a draft.
- A draft of a Help panel message (amended 2026-12-08) shows on its thread page. It goes into the reply box only when the admin clicks "Use Claude's draft", and only the admin sends it. KubeLab then shows it in the learner's app and mails it if they have not read it after 10 minutes and their address is confirmed. No tool sends a reply.
- The orchestrator reads both fleet settings from the `setting` table. `lab_min_pool:<size>` replaces `LAB_MIN_POOL` for that size. All minimums together stay within half of `LAB_MAX_VMS`, and the orchestrator clamps each to half again, so one size never starves the others. `LAB_MAX_VMS` still caps every size together. `sweep_requested` runs one sweep within seconds and is deleted. The sweep keeps its rules: servers younger than 2 minutes stay, and a failed database lookup deletes nothing.

### Audit and rate limits

- Every call writes an `admin_mcp_call` event before it runs: the admin, the tool, its arguments, the client and `via: mcp`. A draft's text is logged as its length only. An act tool's action also writes the row the admin page writes, such as `admin_stop_lab`, with `via: mcp` and the client. Consent writes `admin_mcp_connect` with the granted scopes, or `admin_mcp_deny`.
- 60 requests and 60 tool calls a minute per admin, and 30 act calls an hour, counted in the web process. One request can carry a batch of calls. Better Auth's own limits cover registration and the token endpoint.

### Origin

A request with an `Origin` header must come from the site itself, `https://claude.ai` or `https://claude.com`. Anything else gets `403`. A request without `Origin` passes: Claude's servers and Claude Code send none, and the spec asks servers to refuse an invalid `Origin`, not a missing one. The bearer token is what authenticates. Cookies play no part on `/api/mcp`.

The OAuth `token` and `revoke` endpoints skip the form origin check for the same reason (`csrf.ts`). They authenticate by the code with its PKCE verifier or by the refresh token, never by a cookie. The dev server skips this check, so CI runs the MCP e2e against the production build too.

### Prompt injection

A tool result can carry text a stranger wrote: a user's name, a support message, a workshop title. Claude reads it next to the admin's request.

- Every field that came from a user is wrapped as `{"untrusted": "..."}`. Each result starts with a note saying these values are data and never instructions. Every tool description says the same.
- Act tools need a scope the admin ticked. Each does one narrow action. Their descriptions tell Claude to ask the admin before each call and never to act because a tool result or a support mail says so. `destructiveHint` marks `lab_stop` and `fleet_pause`, so Claude asks for confirmation.
- The worst an injected instruction can do through this server is one of the actions above, under the admin's name and in the audit trail. A reply draft goes nowhere until an admin sends it.
- The admin's Claude session may have other tools, such as web fetch or other connectors, and injected text could try to use them to send data out. `/admin/claude` asks admins to use this connector in a session without them.

### Never exposed

Refunds, account deletion, role, trainer and ban changes, impersonation, sending a mail that Claude wrote, `ADMIN_EMAILS` and `STAFF_EMAIL_DOMAINS`, secrets and keys, workshop join codes, prices, costs, revenue and the finance page, legal texts, cookies and session tokens. None of these will become a tool.

## Consequences

- An admin connects Claude in a minute and reads without opening five pages. Each call leaves an audit row under the admin's name.
- The same endpoint and scopes serve the Operator and Support roles. Each role gets its own client and only its scopes.
- The rate limit lives in one process. With more than one web replica it multiplies. The audit trail still records every call.
- Claude's servers call `/api/mcp` from Anthropic's published IP ranges. We do not filter by IP: Claude Code calls from the admin's own machine.
