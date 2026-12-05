# 0004: Lab security: lock the boundary, free the inside

- Status: accepted (implementation in progress)
- Date: 2026-12-04
- Extends: 0001 (lab plane), 0003 (previews)

## Context

Anyone can sign up and gets root in a VM. Learners need that freedom: privileged pods, kernel modules, network tools, broken clusters to repair. Restricting what runs inside the VM would break CKS-style exercises and protect nothing, because root can undo any restriction.

Almost every real abuse needs something outside the VM:

| Abuse | Needs |
|---|---|
| Crypto mining | A mining pool on the internet |
| Spam | Outbound SMTP |
| Port scanning, DDoS | Arbitrary outbound connections |
| Phishing, malware hosting | A public URL |
| Proxying illegal traffic, torrents | Arbitrary outbound connections |
| Data exfiltration, command and control | Outbound connections or DNS |
| Attacks on other learners | A network path to their VMs |
| Attacks on KubeLab | The gateway, or secrets in the VM |
| Free-tier farming | Cheap new accounts |

## Decision

Learners keep full root inside their VM, with no restrictions there. Everything around the VM is locked down and logged.

### 1. Network

- **Inbound:** the Hetzner Firewall denies everything. The agent dials out (0001).
- **Outbound:** the Hetzner Firewall allows four destinations, all on the platform node's IPv6 (0001, 0002):

  | Destination | Port | Purpose |
  |---|---|---|
  | Gateway | 443 | Agent tunnel |
  | DNS resolver | 53 (UDP and TCP) | Split DNS, see below |
  | SNI proxy | 80, 443 | Allowlisted domains |
  | Registry mirror | 443 | Container images, pull only |

  All other traffic is dropped, including SMTP, DNS-over-TLS and DNS-over-HTTPS to public resolvers, and mining ports. Learner VMs have no IPv4 (0001).
- **Split DNS and an SNI proxy instead of an explicit HTTP proxy.** The resolver answers allowlisted names with an AAAA record for the proxy's IPv6 and no A record, and returns NXDOMAIN for everything else. The proxy forwards by TLS SNI or HTTP Host header to the real destination. `curl`, `apt`, `helm` and `git` work without proxy settings. Our resolver never asks upstream, so it cannot carry a DNS tunnel.
- **Allowlist** in `deploy/egress/allowlist.txt`, reviewed like code. It starts with what exercises and everyday Kubernetes work need: Debian mirrors, GitHub (releases, raw, codeload), get.helm.sh, artifacthub.io, Kubernetes docs and release downloads, PyPI and npm. A new entry needs a reason in the PR and a `security-reviewer` run.
- **Registry mirror:** a pull-through cache for docker.io, ghcr.io, quay.io, registry.k8s.io and gcr.io, wired into k3s through `registries.yaml` and into Podman through `registries.conf.d`. Pull only, never push. Docker Hub images come from Google's cache `mirror.gcr.io` first and from Docker Hub only when the cache lacks them, so Docker Hub's pull limit rarely applies.
- **Per-VM limits** at the proxy and the mirror, keyed by the VM's /64: 64 connections over HTTPS (mirror included) and 16 over HTTP, 5 MB/s each. On the node, nftables caps each /64 at 10 MB/s per direction, with a 20 MB burst. Requests are logged with the source address, which the assignment log maps to a user. Denied lookups are logged.
- **Only live learner VMs** reach the egress address. An nftables set on the node holds the /64 of every VM that is not being deleted. The gateway lists them, and a loop on the node syncs the set every 2 s. Until the first sync, nobody gets through. The proxy cannot reach private, cluster, metadata or node addresses, whatever public DNS answers: it resolves upstreams over IPv4 only, and a NetworkPolicy blocks those IPv4 ranges. k3s's policy controller does not enforce the pod's IPv6 rules.
- **No private networks**, so learner VMs cannot reach each other (0001).

### 2. Provider account

Providers handle abuse reports per account, so learner VMs run in an account or tenant dedicated to KubeLab. On Hetzner, KubeLab is the only production workload in its account. The orchestrator's token is scoped to the lab project.

The rules in this ADR are provider-agnostic. A new driver (Infomaniak, Natron Cloud) maps them to that provider's tools: firewall or security groups for inbound deny and the egress allowlist, no shared networks between learner VMs, and a dedicated project or tenant.

### 3. Gateway

The gateway is the only KubeLab component a VM can reach. Everything it receives from an agent is hostile.

- Already in place: read limits per socket, capped exec output and stderr, an archive size cap, timeouts on every stream, constant-time key comparison, the boot key bound to the VM's IP on Hetzner, and the agent key cleared and rotated on every rebuild.
- To add: rate limits on agent connects per IP and per VM, fuzz tests for the agent protocol, and a Cilium policy that lets the gateway reach Postgres and object storage only.
- The gateway never holds provider credentials. Only the orchestrator does, and the orchestrator is not reachable from VMs.

### 4. Secrets in the VM

None. User-data holds the gateway URL, the VM id and a boot key that is useless without the VM's IP. Golden snapshots contain no keys. State archives pass through the tunnel. VMs never hold storage credentials.

### 5. Time and resources

- Idle stop after the plan's idle timeout, counted from terminal input. A miner left running dies with the session, which here means the environment: the shell outlives a closed terminal socket (one `dtach` session per VM, so a reload keeps it) and ends with the stop and rebuild.
- The shell session accepts input from every attach. Only the environment's owner gets a terminal token, and an impersonating admin gets none. A future trainer or support view gets its own shell or a read-only copy in the gateway, never an attach to the learner's session.
- A hard session length, monthly hour quotas and one active environment per learner, enforced by the control plane.
- Global and per-size VM caps, the kill switch and the orphan sweeper bound the worst case in cost.
- The orchestrator reads CPU and network metrics from the Hetzner API. A VM near full CPU for a long time, or with unusual traffic, is flagged for review. It is not stopped automatically, because CPU-heavy exercises are legitimate.

### 6. Previews

Previews use `kubelab.run` (0003) and are owner-only by default. A page a learner builds cannot phish anyone, because only its owner can open it. Public share links come later, with expiry, a visible "learner content" banner and an abuse report link.

### 7. Accounts

- Email verification, ALTCHA proof of work, a disposable-domain blocklist, rate limits per IP and per account.
- Free hours are capped. Higher limits require a paid plan; the Stripe payment is the identity signal.
- Admins can ban a user. A ban stops their environment and revokes their sessions.

### 8. Traceability and response

- Every assignment of a VM to a learner is logged: user, environment, VM, public IP, start and end. VMs keep their IP across rebuilds, so the IP alone does not identify a learner. Logs are kept for 90 days for abuse handling and named in the privacy policy.
- Abuse report playbook (`docs/runbooks/abuse.md`): look up IP and time, ban the user, stop the environment, keep the evidence, reply to the provider within one hour.

## Residual risks

- **DNS through Hetzner's resolvers.** Hetzner's firewall always lets traffic to its own DNS resolvers through, whatever the outbound rules say. A learner can point a VM at them, resolve any name and tunnel data over DNS (a few KB/s). VMs use our resolver by default; nothing at the firewall can close this.
- **Domain fronting.** The proxy checks only the outer TLS name. Behind a CDN-hosted entry (npm on Cloudflare, PyPI on Fastly, kubernetes.io on Netlify), a client could send a different Host header or an ECH inner name and reach another site on that CDN. Cloudflare and Fastly reject a mismatched Host; ECH is not tested. Accepted for launch: it needs a deliberate client, and the traffic still leaves through our logs and limits.
- **IPv4 hosts in Hetzner's DHCP lease.** An IPv6-only VM still gets IPv4 routes to the metadata service and one more Hetzner address, and pods reach them too (ADR 0001). Whether the Hetzner Firewall lets arbitrary ports through to them is not tested.
- **A deleted VM's /64** keeps access for up to 2 s after its deletion starts, as long as the gateway answers. While the gateway is down, the node keeps the last synced set, so VMs deleted meanwhile stay allowed until the next sync. Hetzner can hand a /64 to another customer only once the server is gone.
- **The mirror's own IPv6 traffic.** k3s does not enforce IPv6 rules in a NetworkPolicy, so the egress pod can reach cluster-internal IPv6 addresses. The proxy resolves IPv4 only and stays out. The mirror dials only its five fixed registries and mirror.gcr.io, but a public image whose manifest names a foreign-layer URL is not tested.
- **The mirror** keeps images pulled within 30 days on a fixed 30 GB filesystem. When it is full, pulls through the mirror fail until garbage collection frees space; Postgres is not affected.

## Flexibility kept

- Full root and full Kubernetes: privileged pods, host networking, any CNI, kernel modules, `kind` and `k3d` inside the VM.
- Any public container image, through the mirror.
- The common download sources, without proxy settings.
- Learners can ask for more domains through support. An open-egress mode may follow for verified enterprise customers, with rate limits and its own ADR.

## Consequences

- Exercises cannot assume open internet access. Content CI runs with the same allowlist.
- Each region needs an egress host (resolver, SNI proxy, registry mirror) with fixed IPs. It must be highly available: if it is down, labs cannot pull images.
- Some tools break without matching allowlist entries. Support turns those requests into allowlist PRs.
- The docker driver runs privileged containers and isolates nothing. It is for local development and CI only.
