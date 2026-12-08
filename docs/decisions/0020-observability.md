# 0020: Observability

Status: accepted (2026-12-08). Built as described below, with the changes listed under "As built".

Builds on: 0002 (platform node), 0019 (agent operations).

## Context

- `/admin/system` answers "is everything OK right now?" from Postgres, the gateway's internal API and a status row the orchestrator writes every minute. Server errors are recorded and grouped in the database.
- Both only help while someone looks. Nobody is told when something breaks, and the Operator role of ADR 0019 waits for alerts.
- The orchestrator and the gateway serve Prometheus metrics on loopback (platform runbook, "Metrics"). Nothing scrapes them, so there is no history: counters reset with the pod.
- Logs go to stdout. `kubectl logs` shows the current and the previous container and nothing older.
- Everything runs on one node. A watcher on that node goes down with it.
- Base backups are Kubernetes objects. The web app has no Kubernetes access and cannot show them.

## Options

|              | In-app only                                                      | Prometheus, Grafana and Loki on the node                                       | Hosted EU service                                                                      | The owner's existing Prometheus                                                   |
| ------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Effort       | Built. A mail job for red checks: half a day                     | 2 to 4 days, then chart upgrades with every maintenance window                 | 1 to 2 days: an agent on the node, scrubbing, a subprocessor entry                     | 1 to 2 days: an authenticated scrape route, a NetworkPolicy, rules in this repo   |
| Running cost | Nothing                                                          | About 1 GB of memory and 10 to 20 GB of disk on a node that also runs Postgres | A free tier fits today's volume. Cost grows with log volume                            | Nothing on our node. A few hundred series in a stack that exists                  |
| Privacy      | Stays in our database. No addresses, bodies or query strings     | Stays on our node. Web logs hold client addresses and need a short retention   | Data goes to a vendor: DPA, subprocessor list, privacy policy, scrubbing before upload | Metrics carry no personal data (the label rule). They leave the node to the owner |
| Gives        | The present state, grouped errors, a mail when a check turns red | History, dashboards, alerts, log search                                        | History, alerts, log search, error tracking with stack traces, a view from outside     | History, alerts through routing that already pages someone, a view from outside   |
| Misses       | History. No alert when the node or the web app is down           | No alert when the node is down. One more thing that can fill the disk          | Data control. Another vendor to watch                                                  | Logs and stack traces                                                             |

Examples of the hosted option: Grafana Cloud in its EU region, Better Stack, Sentry with EU data residency.

## Decision

Scrape the lab plane and Postgres from the owner's existing Prometheus, and keep the in-app pages.

- Besides a hosted service, it is the only option that notices a dead node. It adds no vendor.
- The metrics carry no personal data by design: label values are fixed strings or plan sizes.
- It adds nothing to the node, which is the single point of failure and also runs Postgres.
- Alerts land in routing and on-call that exist.

Logs stay on stdout for now, with the in-app error groups. Shipping them to the owner's existing Loki is a later step with its own amendment here: it needs a scrub of client addresses and a retention of at most 14 days.

### How

1. Orchestrator and gateway: `LAB_METRICS_ADDR=:9090` and `:9091` in the pod. A NetworkPolicy admits only Traefik on those ports.
2. One Ingress on a host of its own with two Traefik middlewares: an allowlist of the scraper's egress addresses and basic auth. It routes to the orchestrator, the gateway and CloudNativePG's metrics port (9187), which reports WAL archiving. Whether the pinned Barman Cloud plugin reports the last base backup there too needs a check before step 5; if not, the backup alert reads the Backup objects instead. The smoke test checks that it answers 401 or 403 without credentials, as it checks `/metrics` on the gateway today.
3. A node exporter on the node, reachable only through the same route, for disk, memory and load.
4. The external Prometheus scrapes every 30 seconds and probes `https://kubelab.ch/healthz` and `https://gateway.kubelab.ch/healthz` with its blackbox exporter.
5. Alert rules live in this repo (`deploy/alerts.yaml`), so changes get a review. The owner's stack loads them.

### As built

- **A path, not a host.** The route is `https://gateway.<host>/scrape/<target>`. A host of its own would have needed a DNS record and a certificate of its own. cert-manager backs off for up to a day when the record is missing at the first deploy.
- **The allowlist and the password live in kubelab-ops.** The scraper's addresses are internal, so the `ipAllowList` Middleware comes from sops with the basic-auth Secret. Without either, Traefik drops the route and it answers 404.
- **The node exporter runs on the host network**, bound to the node's IPv4, behind the cloud firewall. A pod network address would have needed an Ingress in its own namespace and node counters seen from a pod.
- **No NetworkPolicy on the Postgres pod.** One that admits only Traefik on 9187 must also list every client of 5432 and the operator's status port. Its metrics hold no personal data.
- **The Barman Cloud plugin reports the last base backup** on 9187, so the backup alert needs no reader of the Backup objects.
- **Failed provider calls are not here.** The orchestrator posts them to Slack, with failed starts, VMs that do not boot and hung stops (`LAB_ALERT_WEBHOOK`).

## First alerts

Ordered by harm. "Page" wakes someone, "ticket" opens an `ops` issue (ADR 0019). The last column says what the Operator role of ADR 0019 does, within its allowlisted runbooks. Everything else goes to the owner.

| Alert                                                                                  | For              | Severity | Operator                                                                                 |
| -------------------------------------------------------------------------------------- | ---------------- | -------- | ---------------------------------------------------------------------------------------- |
| A scrape target or the `kubelab.ch` probe fails                                        | 3 minutes        | Page     | Restarts a crash-looping web app, gateway or orchestrator. A dead node goes to the owner |
| WAL archiving fails, or nothing archived for 30 minutes                                | 10 minutes       | Page     | Opens an issue. The storage key is the owner's                                           |
| No completed base backup in 26 hours                                                   |                  | Ticket   | Opens an issue                                                                           |
| `kubelab_learner_firewall_ok == 0`: no VM is created or rebuilt                        | 5 minutes        | Page     | Restarts the orchestrator once. A provider token problem goes to the owner               |
| `kubelab_gateway_agents == 0` while VMs are ready: agents cannot reach the gateway     | 5 minutes        | Page     | Restarts the gateway once                                                                |
| Node disk above 80 %                                                                   | 15 minutes       | Page     | Opens an issue                                                                           |
| `kubelab_vms{state="deleting"} > 0`: a delete hangs and the server keeps costing money | 10 minutes       | Ticket   | Runs the sweep                                                                           |
| Any `no_capacity` failure, or the pool below target while labs are not paused          | 1 h / 15 minutes | Ticket   | Scales the warm pool within the VM cap                                                   |
| `increase(kubelab_provider_errors_total[15m]) > 5`                                     |                  | Ticket   | Pauses new labs if servers leak, then opens an issue                                     |
| A certificate expires within 14 days                                                   |                  | Ticket   | Opens an issue                                                                           |

The other ideas in the platform runbook (orphans swept, kill switch on for an hour, slow starts, rejected agents) start as tickets and move up only if they ever mattered.

The Operator reads the same state as a person: `/admin/system` and `/admin/errors` answer JSON to `accept: application/json`, behind the same admin check. How the Operator signs in is an open point of ADR 0019.

## Consequences

- KubeLab depends on the owner's monitoring stack. If that moves, the scrape route and the rules move with it.
- One public route serves metrics. It is guarded by an allowlist and a password, and the smoke test proves it refuses without them.
- No log search until the Loki step. An incident timeline rests on `kubectl logs` and the error groups.
- No stack traces beyond what the error table stores. If errors grow hard to place, a hosted error tracker is the next option to weigh.
- The in-app pages stay: they are what the Operator role reads, and they work while the external stack is down.
