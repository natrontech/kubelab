# 0024: Central logs

Status: accepted, in production with the owner's yes. The open points at the end wait for the owner.

Builds on: 0002 (platform node), 0004 (lab security), 0020 (observability).

## Context

ADR 0020 chose metrics first and left logs on stdout: "No log search until the Loki step." That was a decision for a launch week, not a design. Today:

- Pod logs live on the node until the kubelet rotates them. `kubectl logs` shows the current and the previous container, one pod at a time. A daily job drops lines older than 30 days.
- The node's journal (sshd, sudo, k3s, unattended-upgrades, the kernel) is read over SSH, one command at a time.
- `/admin/errors` groups the web app's unexpected errors. The orchestrator posts seven lab plane checks to Slack. The owner's Prometheus scrapes metrics (ADR 0020).
- Traefik writes no access log, and the Kubernetes API writes no audit log.

What is missing: one place to search all of it, logs that outlive a pod or the node, alerts on events only a log shows (a login on the node, an out-of-memory kill, a burst of 5xx), and one rule that keeps secrets out.

Constraints: one node that also runs Postgres (ADR 0002). Learners are root in their VMs, so nothing from inside a VM can be trusted (ADR 0004). The privacy policy says server logs live 30 days.

## Options

|              | (a) On the platform node                                        | (b) The owner's existing log stack                                                  | (c) A hosted service                                                      |
| ------------ | --------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Effort       | 3 to 4 days: a collector, a store, six alert rules, an archive   | 2 to 3 days: the same collector, a network path, a tenant, access for every admin    | 1 to 2 days: the same collector, a vendor account                          |
| Running cost | No new bill. About 350 MB of memory and 5 GB of disk on the node | Nothing on our node. Volume in a stack that also serves others                       | Free tiers fit the volume, with 3 to 30 days of retention. Paid above that |
| Privacy      | Logs stay on our node and in our own bucket                      | Logs with client addresses leave the node. ADR 0020 asked for a scrub and 14 days    | Logs leave to a vendor: a new subprocessor, a DPA, a privacy policy change |
| Gives        | Search, alerts and an archive, also when the other stacks are down | Search next to the metrics, alert routing that exists                               | Search and alerts without running a store                                  |
| Misses       | Search while the node is down. The archive survives the node     | Control of retention and access. Search depends on a stack this repo does not define | Control of the data. One more vendor to watch                              |

## Decision

Option (a): one collector and one store on the platform node, alerts through the Slack path that exists, an archive in the object storage that already holds the backups.

- Logs hold client addresses and whatever an error quotes. Keeping them on our node and in our bucket needs no new subprocessor and no scrub of addresses, which a security log needs.
- The node has the room. The volume is small: a handful of pods and one journal.
- The redaction, the alert rules and the retention live in this repo, with a test.
- The collector is the same in (b) and (c). Moving later means a second sink, not a rewrite.

### The two parts

Checked against the docs and releases on 2026-12-08.

**Store: VictoriaLogs v1.55.0, one binary.** It has a search UI of its own (`/select/vmui/`), retention by days and by disk space, and an HTTP query that returns a count. It keeps data on a local disk only, so the archive is the collector's job. Loki has no UI without Grafana, and its filesystem store does not delete by disk usage. Neither posts to Slack by itself: Loki's ruler and VictoriaLogs' vmalert both need an Alertmanager. So the alerts run in the orchestrator, which already posts there.

**Collector: Vector 0.63.0, one pod.** It reads log files and the journal, rewrites lines with regular expressions, writes to the store and to S3, and needs no access to the Kubernetes API. Grafana Alloy reads the same sources, but its only S3 writer is experimental and it has no way to test a pipeline before deploy.

### Sources

| Source | Read from | Why |
| --- | --- | --- |
| Every pod on the node: web app, gateway, orchestrator, egress proxy, Postgres, Traefik, cert-manager, the operators | `/var/log/pods` | What the platform did and what failed |
| Traefik's access log, new | Traefik's pod log, as JSON | Who asked for what and what they got: status, method, host, path, client address. No headers and no query strings |
| The node's journal: sshd, sudo, k3s, unattended-upgrades, the kernel | `/var/log/journal` | Logins, privilege use, upgrades, out-of-memory kills |
| The Kubernetes audit log, new | A file k3s writes, level Metadata | What a person with the admin kubeconfig read or changed, and every shell or tunnel into a pod. Never a request or response body. The cluster's own parts and service accounts are left out: they are thousands of lines an hour, and the price is that a service account reading a Secret leaves no line |
| Admin actions | One line from the web app per audit row | The row in Postgres stays the record. The line puts the action on the same timeline |

### Not collected

- Anything from inside a learner VM. Learners are root there, so every line could be forged, and their shells and clusters are their content.
- Terminal input and output. No component logs it, and none will.
- Request and response bodies, headers, cookies and query strings.
- SQL statements. Postgres logs errors and slow starts, not queries.

### What a stored line looks like

The collector builds every line from a few fixed fields: `_time`, `_msg`, `source` (`pod`, `access`, `journal`, `audit`) and, by source, `namespace`, `pod`, `container`, `unit`, `transport`, `status`, `path`, `client`, `user`, `verb`, `resource`, `object`.

Every log line is untrusted text. The web app logs what a visitor sent, and sshd logs a user name an attacker chose. So:

- Nothing from a line becomes a field name. `source`, `namespace`, `pod`, `container`, `unit` and `transport` come from where the line was read: the file's path, and the fields journald sets itself.
- Alert rules select on those fields and on the start of the line, never on a word anywhere in it.
- An alert in Slack is a fixed text with a count. No log content leaves for Slack.
- The search UI shows a line as text. Checked on 2026-12-08 with planted HTML in every view, also with its Markdown and ANSI options on.

### Redaction

The collector rewrites every value before the line goes anywhere. Stored and archived lines are the same redacted lines. The container runtime splits a line at 16 KiB: the collector joins the parts first, so a secret across the cut is one secret. A line that fails in the pipeline is dropped, never stored as it came.

| Shape | Becomes |
| --- | --- |
| `Bearer` and `Basic` credentials, which covers the internal gateway token | `Bearer [redacted]` |
| A value after a name that says secret: `token`, `secret`, `password`, `pwd`, `authorization`, `signature`, anything ending in `key`. Quoted values of any length, also with spaces | the name, then `[redacted]` |
| Cookies, and Better Auth's session cookie by name | `[redacted]` |
| Query strings: sign-in links, terminal tokens | `?[redacted]` |
| `user:password@` in a URL: database URIs | `[redacted]@` |
| Webhook URLs | the host, then `[redacted]` |
| Keys with a known prefix: Stripe (`sk_`, `rk_`, `pk_`, `whsec_`), Resend, GitHub, Slack, AWS | the prefix, then `[redacted]` |
| JSON Web Tokens | `[jwt]` |
| 32 or more hex characters: tokens, boot keys, also container IDs and digests | the first 8 characters, then `[redacted]` |
| Any other run of 32 or more letters and digits | `[redacted]` |
| Base64 of 40 or more characters with digits and both cases | `[redacted]` |
| An SSH key's fingerprint | the first 8 characters, then `[redacted]` |
| A workshop code or an invitation in a path (`/join/`, `/app/team/accept/`) | `[redacted]` |
| Private key blocks, to the end of the message | `[private key]` |
| Six digits in a line that mentions a code: one-time sign-in codes | `[code]` |
| Email addresses | `[email]`, see the open points |

Client addresses stay. A security log without them answers nothing, and the privacy policy names them.

`deploy/logs/test.sh` plants one fake secret of each shape, runs the real pipeline in Docker and fails if any of them is in the store or in the archive.

Redaction by pattern misses a secret in a shape nobody thought of. The first defence stays what it is today: the apps do not log secrets.

### Search

`./deploy/platform.sh logs ENV` opens the store's UI on `localhost` through SSH, like `mail` does for Mailpit. No public hostname, no route in Traefik and no page in the web app: who can search the logs is who holds the node's SSH key. A page behind the admin passkey would put every log line one bug in the web app away from a browser.

The store listens on the pod's IPv4 address only, and a NetworkPolicy admits the collector and the orchestrator. k3s enforces no IPv6 policy, so there is no IPv6 listener. The deploy's smoke test checks from another pod that the store does not answer.

The store has no login: the tunnel is the access control. Its management endpoints (delete, merge, flush, profiles) each get a key nobody knows, read from a file at start, and it sends no CORS header.

### Alerts

The orchestrator already posts to Slack when a check turns red and once more when it turns green (`LAB_ALERT_WEBHOOK`). Log alerts are seven more checks in that list. Each is a fixed query that returns a count.

| Alert | Red when |
| --- | --- |
| Login on the platform node | 1 or more accepted SSH logins in 60 minutes. A deploy logs in too: one message per working session, not per command |
| Logins from several addresses | accepted SSH logins from 2 or more addresses in 60 minutes. The alert above is already red during a deploy, so a second login would post nothing |
| Sign-in attempts fail | 20 or more sign-in requests refused in 15 minutes |
| Server errors | 10 or more responses with a 5xx status in 5 minutes, without the gateway's host and the file API |
| Orchestrator errors | 5 or more error lines in 15 minutes, without the errors of one lab |
| Out of memory | the kernel killed a process in the last 60 minutes |
| Logs stopped arriving | the journal or the pod logs sent no line for 15 minutes, or the store has not answered for 5 |

What a learner can cause alone stays out of the counts. A learner's own VM decides the status on the gateway's host and in the file API, and one broken lab logs four known orchestrator errors: the lab alerts count those by learner. "Sign-in attempts fail" is the exception. Anyone can send 20 bad requests, and that is what it reports.

A log store that hangs costs the alert loop one timeout a minute. The other checks still post.

A failing certificate renewal is not here: `KubeLabCertificateExpires` (ADR 0020) covers it. An alert needs the orchestrator and the store, and both run on the node they watch: someone with root there can stop them. A dead node is still the owner's Prometheus.

### Retention and archive

- **On the node: 30 days, at most 5 GB.** The store drops whole days. When the disk limit is reached it drops the oldest day early. It keeps the two newest days even above the limit, so it gets a filesystem of its own: an 8 GiB file on the node, like the registry mirror's cache. A flood of lines fills that file and not the disk Postgres writes to.
- **In object storage: the same redacted lines** as gzipped JSON under `date=YYYY-MM-DD/`, written every 5 minutes. The bucket's lifecycle rule deletes them, set one day under the promise because it runs once a day. How long is an open point: 30 days needs no change to the privacy policy.
- **Restore:** download the days in question and load them into a store on a laptop. The runbook has the commands, and `test.sh` runs them.
- The archive key lives on the node. An object storage key is valid for every bucket of its project, so the bucket and its key get a project of their own: the collector's key must not reach the backups. Someone with root on the node can delete the archive. A bucket with Object Lock would stop that. It is a later step, because a locked object cannot be deleted before its time either.

### What it costs the node

Measured in the dev rehearsal. Limits: 256 Mi for the collector, 512 Mi for the store, an 8 GiB file for its data. No new bill: the bucket fits the object storage that exists.

## Consequences

- One more thing on the node that writes to disk. The store's own filesystem caps it at 8 GiB, and `KubeLabDiskFull` (ADR 0020) watches the rest.
- A line can join many 16 KiB parts. After redaction a value is cut at 64 KiB, below the store's limit of 256 KiB per line, and Traefik refuses requests with more than 32 KiB of headers. Without both, one large request could become a line the store refuses or a few hundred could exhaust the collector's memory.
- Anyone can write access lines by sending requests. An access line keeps 2 KiB of the path, so one request adds at most about 5 KiB before compression, not 64 KiB. When the store is full or stuck, the collector drops the lines meant for it and keeps reading the node and filling the archive.
- Traefik restarts once to turn the access log and the header limit on, and k3s restarts once for the audit log. Open terminals reconnect. If k3s does not come back with the audit settings, the node script removes them, restarts k3s and stops the deploy.
- While the node is down there is no search. The archive is complete up to the last 5 minutes.
- The collector runs as root with no capabilities, reads the node's logs through read-only mounts and has no Kubernetes credentials. A NetworkPolicy lets it reach the store and the bucket.
- The orchestrator can read the log store and could write lines into it. It already holds the database and the provider token.
- ADR 0020's "Loki step" is replaced by this.

## Open points for the owner

1. **Archive.** A bucket and a key for it, and how long the archive lives. 30 days matches the privacy policy as it is. 90 days matches the lab assignment log and needs a new sentence there. Until the Secret exists, the archive is off and everything else works.
2. **Email addresses.** Masked by default. Unmasked would make "what happened to this learner" a search, and puts addresses in the store and in the archive.
3. **The privacy policy.** It names the logs of the web app, the gateway and the egress proxy. The node's system logs and the audit log are new. A pull request with the sentence waits for sign-off.
4. **Production.** Answered with the pull request that moved the stack from the dev overlay to the platform overlay.
