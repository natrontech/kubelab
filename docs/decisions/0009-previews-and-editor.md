# 0009: Previews, Ingress hosts and the editor

- Status: proposed
- Date: 2026-12-04
- Extends: 0001 (lab plane), 0003 (previews domain), 0004 (lab security)
- Amends: 0004 section 5 (idle is counted from more than terminal input)

## Context

Learners serve web pages from their VM: an nginx pod, an Ingress, Headlamp, Grafana, Argo CD. Today they can only check them with curl in the terminal:

```bash
curl -H 'Host: dev3.kubelab.local' http://localhost/
```

The checks run the same request, and the CKA and CKAD exams test the same way. Exercises work without a browser. Learners still want to see the page they built, and many want an editor for YAML instead of vim.

Both mean serving content the learner controls to the learner's browser. Inside the VM nothing changes: the learner is root there already (0004). The risk is in the browser. Content from a learner's VM must never run on a KubeLab origin, where it could read the KubeLab session and act as the user.

## Decision

One mechanism covers previews and the editor: the gateway proxies HTTP from a browser to a target inside the VM, through the agent tunnel that already exists (0001). The VM keeps its inbound deny rule.

### 1. Tunnel

- A new stream kind `tcp` in `proto.Open` names a target: a port on `127.0.0.1`, or the fixed editor socket. The agent dials only those, never another address.
- The gateway runs a reverse proxy whose transport opens one `tcp` stream per connection. HTTP/1.1 and WebSocket upgrades pass through. That is enough for VS Code, Grafana and most cluster UIs.
- Everything the agent returns is hostile, as in 0004 section 3: a cap on header size, timeouts on every stream, and per-environment limits on concurrent connections and bandwidth like those at the egress proxy.

### 2. Domain and origin

- Previews and the editor run on `kubelab.run` (0003), never on a kubelab.ch name.
- Every preview gets its own host, `<id>.kubelab.run`, where `id` is 16 random base32 characters. Each preview is its own origin, so one learner's page cannot reach another learner's preview or KubeLab.
- One wildcard certificate for `*.kubelab.run` covers every host, because all of them sit one level deep.
- kubelab.ch keeps `X-Frame-Options: DENY`, so a preview cannot frame the app.
- Locally and in CI the domain is `*.preview.localhost`. Chromium and Firefox resolve it to loopback, so dev and e2e tests need no public domain.

### 3. Access: owner-only

- A row in a new `preview` table holds the id, environment, user and target: a port, an Ingress host with port 80 or 443, or `editor`. Drizzle adds it with a new migration. Rows go away with the environment.
- The web app creates the row and returns `https://<id>.kubelab.run/_kubelab/auth?t=<token>`. The token is HMAC-signed like the terminal token (`token.Sign`), binds preview id and user, is valid for 60 s and works once. The gateway keeps used tokens in memory, which works because it runs as one replica (`deploy/base/gateway.yaml`).
- The gateway trades the token for a cookie `__Host-kubelab_preview` (Secure, HttpOnly, SameSite=Lax, host-only) and redirects to `/` with `Referrer-Policy: no-referrer`. The `__Host-` prefix stops a page on another preview host from planting the cookie.
- On every request the gateway checks the cookie, and that the environment is ready and still belongs to the user. It caches that check for 15 s, as the terminal does.
- The gateway strips its cookie from requests to the VM. It drops any `Set-Cookie` from the VM that uses the same name.
- Without a valid cookie the gateway answers 401 with a link back to the exercise. Public share links stay later work (0004 section 6).

### 4. Ingress hosts

An Ingress routes by `Host` header, so a plain port preview only reaches Traefik's default backend. A preview with an Ingress host target:

- sends `Host: dev3.kubelab.local` to `127.0.0.1:80`;
- with TLS, connects to port 443 with that name as SNI and accepts the cluster's own certificate, because the learner controls both ends;
- rewrites a `Location` header that points at the Ingress host to the preview host, and removes `Domain` from `Set-Cookie`, so logins and redirects keep working.

Absolute links inside a page body are not rewritten.

Content keeps its `*.kubelab.local` hosts and its curl checks. The content schema gets an optional `previews` list:

```yaml
previews:
  - host: dev4.kubelab.local # Ingress host, port 80
  - port: 8080 # a plain port on the VM
```

The player shows one "Open in browser" button per entry. A field in the player also takes any port or host, for work outside the exercise.

### 5. Editor

- openvscode-server, pinned, installed by `images/env/install.sh`, so the container image and the snapshot both carry it.
- The agent starts it on the first editor request. It listens on a Unix socket, `/run/kubelab/editor.sock`, mode 0600. With no TCP port, pods on the host network cannot reach it.
- Settings: workspace `/root`, telemetry off, autosave after one second.
- Extensions come preinstalled from Open VSX and pinned: YAML (Red Hat) and Kubernetes. No extension gallery is configured, and open-vsx.org stays off the egress allowlist.
- We do not use Microsoft's VS Code Server or the Visual Studio Marketplace. Their license terms limit them to Microsoft's own products.
- The editor opens in its own browser tab. An iframe inside kubelab.ch would need third-party cookies, which Safari and Firefox block or partition.

### 6. Idle

Today the gateway counts terminal input from the player (0004 section 5). An editor connection sends keep-alives all the time, so its traffic cannot count. Instead the agent reports, once a minute, the newest input it sees in the VM:

- the newest access time of any `/dev/pts` device, as `w` reads it, which covers the editor's own terminal;
- the newest file change under `/root`, which covers editing, because autosave is on.

The gateway updates `last_activity_at` from that report. Preview traffic never counts.

A learner can fake these reports, as they can script terminal input today. The hard session length and the monthly quotas stay the real bound.

## Rollout

Each step ships behind a flag and works locally before `kubelab.run` exists:

1. `tcp` stream, preview proxy, auth handshake and port previews.
2. Ingress host targets and the `previews` field in content.
3. The editor and the agent's activity report.

Tests:

- The e2e suite opens the nginx page of `04-fix-ingress` through a preview and loads the editor.
- Gateway tests cover:
  - a request without a cookie;
  - a cookie for preview A on host B;
  - a reused token;
  - a token past its expiry;
  - a VM response that sets the auth cookie;
  - oversized headers from the agent.

## Not now

- Listing the cluster's Ingress hosts in the player automatically.
- Public share links (0004 section 6).
- A read-only terminal view for teachers, and shared editing. Both give another person access to a learner's root shell and need their own ADR.
- A desktop with a browser inside the VM (noVNC, KasmVNC). It is heavy for a small VM and could not reach the internet anyway (0004). Previews cover the cluster UIs.

## Open questions

- Memory: free VMs have 2 GB (0001). If k3s and the editor do not fit, the editor is for paid sizes only. Measure before step 3.
- Confirm the license position on openvscode-server and the two extensions before step 3.
- The `kubelab.run` purchase, its wildcard DNS record and the certificate issuer.

## Consequences

- Preview and editor traffic passes through the gateway and the platform node. The per-environment limits bound it.
- The gateway gets a browser-facing surface on a second domain. It needs the same fuzzing and limits as the agent side.
- The environment image grows by the editor and its extensions.
- Exercises still pass without a browser. Checks and certificates do not change.
