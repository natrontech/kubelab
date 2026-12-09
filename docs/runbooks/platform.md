# Platform node

Production runs on one dual-stack Hetzner server with single-node k3s, in a Hetzner project of its own (ADR 0002). Learner VMs live in a second project, the lab project. The orchestrator's token belongs to the lab project and cannot touch this node.

`deploy/platform.sh` does the work, through make targets. Dev runs everything in the hcloud context `kubelab`. Production uses `kubelab-platform` for the node and `kubelab-labs` for learner VMs and snapshots. Production never uses the dev project: the dev node runs unreviewed builds and holds its project's token. The script refuses to.

## What runs where

| Address | Port | Service |
|---|---|---|
| public IPv4 | 80, 443 | Traefik: kubelab.ch, gateway.kubelab.ch |
| `<prefix>::1` | 80, 443 | Traefik, same as IPv4. Learner VMs reach the gateway here. |
| `<prefix>::2` | 53 | Resolver for learner VMs (split DNS), live learner VMs only |
| `<prefix>::2` | 80, 443 | SNI proxy for allowlisted names, registry mirror, live learner VMs only |
| any | 22 | SSH, key only. kubectl runs over SSH; the Kubernetes API is not exposed. |
| cluster only | 9180 | `lab meter` in the egress pod: counts per learner VM for the orchestrator (ADR 0021). Service `kubelab-meter`, not on the egress address. |

Traefik is the only proxy hop. Its Service uses `externalTrafficPolicy: Local`, so the web app and the gateway see client addresses. Do not put a Hetzner Load Balancer in front: the gateway would see the balancer's address and refuse every agent. The gateway's Ingress routes only `/agent`, `/term` and `/healthz`.

## Dev node

The same overlay on a throwaway node, with real learner VMs, all in the `kubelab` project. Names are on sslip.io, so dev needs no DNS.

1. `make snapshot VERSION=dev-1` once (needs `HCLOUD_TOKEN` of the `kubelab` project).
2. `make platform-up`: node, firewalls and SSH key (`~/.ssh/kubelab-dev`).
3. `make deploy`: builds the images on the node from this tree, applies `deploy/dev`, waits and runs the smoke checks. On failure it rolls the apps back.
4. `make platform-test`: one exercise in a real learner VM. On a node with object storage it then saves a lab of a test user, restores it in a second lab and removes it again; dev has none (`deploy/dev`), so it skips that and says so. `MIN_POOL=small=1 make deploy` keeps one warm VM, to test pooling; dev runs without a pool by default. `MAX_VMS=4 make deploy` raises the dev cap of 2 learner VMs for a parallel content run.
5. `./deploy/platform.sh mail dev` opens Mailpit on localhost:8025. `./deploy/platform.sh ssh dev k3s kubectl get pods -A` runs kubectl on the node.
6. `make platform-down` when done: the node costs money every started hour.

## Upgrades

`make platform-upgrade` installs package updates, moves k3s to the version pinned in `deploy/platform/cloud-init.yaml`, reboots if the kernel asks for it and runs the smoke checks. Run it on dev first, then with `CONFIRM=prod ... ENV=prod`. When and in which order: `docs/runbooks/maintenance.md`.

## Deploys and rollback

`make deploy ENV=prod` runs from a checkout of the release tag: the images come from the tag, the manifests from the checkout. The tag is the one on `origin`. `ALLOW_TREE=1` lifts the check for a fix of `deploy/` on top of the tag, and the deploy then prints which commit the manifests come from.

When a smoke check fails, all checks run once more after 20 seconds: one miss can be the network. If a check fails again, or the apply itself fails, the deploy puts back `kubelab-config` (the snapshot id is one of its values) and undoes the apps whose revision the apply moved. It prints one line per app (`undone`, `kept`, `NOT UNDONE`) and says whether the settings were restored: read those lines, a rollback can fail too. It does not undo migrations, NetworkPolicies, Ingresses, the egress pod, the node exporter, the log stack or the node settings for logs. After a rollback, `CONFIRM=prod ./deploy/platform.sh smoke prod` shows what still fails. It changes nothing.

A migration that dropped or renamed something is not undone by any rollback: the previous release then needs a restore (Restore Postgres), so read a release's migrations before you roll back across it.

Rehearse the rollback on dev: `FAIL_SMOKE=1 make deploy ENV=dev`.

## Production bootstrap

1. Create two Hetzner projects, one for the node and one for learner VMs, and an hcloud context for each: `hcloud context create kubelab-platform`, `hcloud context create kubelab-labs`.
2. Build the learner snapshot for the release: `make snapshot VERSION=26.12.1` with the `kubelab-labs` token. Note its id. The target then boots one throwaway server from the snapshot (`images/env/boot-check.sh`) and fails with `snapshot <id> does not boot` unless the agent unit starts and k3s has a Ready node. It relabels a red snapshot (`kubelab/version=does-not-boot`, `kubelab/image=env-does-not-boot`), so no deploy takes it by id or as the newest. If the red was wrong, `hcloud image add-label --overwrite <id> kubelab/version=<version> kubelab/image=env` puts the labels back, then run `images/env/boot-check.sh <id>` again. The version is still in the snapshot's description, `kubelab-env-<version>`. A killed run can leave a server and a firewall labelled `kubelab/managed-by=boot-check`: the next run deletes them.
3. `CONFIRM=prod make platform-up ENV=prod`. It prints the IPv4, the gateway address (`<prefix>::1`) and the egress address (`<prefix>::2`).
4. DNS: `kubelab.ch`, `gateway.kubelab.ch` and `mirror.kubelab.ch` get an A record for the IPv4 and an AAAA record for `<prefix>::1`. cert-manager answers the mirror's HTTP challenge through Traefik; learner VMs resolve the mirror to `<prefix>::2` through the split DNS.
5. Create namespace `kubelab` and apply the Secrets (next section). Deploy refuses prod without them: the first backup runs at once and needs its credentials.
6. `CONFIRM=prod VERSION=26.12.1 HCLOUD_IMAGE=<snapshot id> make deploy ENV=prod`. It fills the addresses, the snapshot and the learner firewall into the overlay, applies it, waits and runs the smoke checks.

Checks the script does not cover:

- The web app's logs show real client addresses, not `10.42.x.x`.
- `CONFIRM=prod ./deploy/platform.sh ssh prod ss -ltnp` shows no listener on `[<prefix>::2]`: the egress Service owns that address.
- `kubectl -n kubelab get cluster,backup` shows a healthy cluster and, after 03:00 UTC, a completed backup.

## Secrets

The overlay expects these Secrets and never contains them:

| Namespace | Secret | Keys |
|---|---|---|
| kubelab | kubelab-web | see `deploy/base/kustomization.yaml` |
| kubelab | kubelab-gateway | LAB_INTERNAL_TOKEN, LAB_TERMINAL_SECRET, S3_ACCESS_KEY, S3_SECRET_KEY |
| kubelab | kubelab-tap-rules (optional) | rules.json: the terminal tap's rules. With it the tap is on from the gateway's next start (see [Terminal tap](#terminal-tap)). |
| kubelab | kubelab-orchestrator | LAB_INTERNAL_TOKEN, HCLOUD_TOKEN (the `kubelab-labs` project), LAB_METER_TOKEN; optional LAB_ALERT_WEBHOOK (see [Lab alerts](#lab-alerts)) |
| kubelab | kubelab-backup-s3 | ACCESS_KEY_ID, ACCESS_SECRET_KEY |
| kubelab-logs | kubelab-logs-s3 (optional) | AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY: an Object Storage key for the bucket `kubelab-ch-logs`, both in a project of their own. A key is valid for every bucket of its project, and the collector's key must not reach the backups. Without the Secret the log archive is off and search works (see [Logs](#logs)). Restart `ds/vector` in `kubelab-logs` after a change. |
| kubelab-egress | kubelab-meter (optional) | LAB_METER_TOKEN: `openssl rand -hex 32`, the same value as in kubelab-orchestrator. Without both the meter answers no one, and the fleet page shows no traffic and no flags. Restart both Deployments after a change. |
| kubelab-egress | kubelab-mirror-hub (optional) | credentials.json: `{"registry-1.docker.io": {"username": "<account>", "password": "<access token>"}, "mirror.gcr.io": {"username": "", "password": ""}}`. The empty `mirror.gcr.io` entry matters: zot otherwise sends the Docker Hub login to every mirror of the registry. Use a Docker Hub account of its own, in no organization, with a "Public Repo Read-only" token: the mirror serves whatever the token can pull to every learner, private repositories included. Without the Secret the mirror pulls anonymously, under Docker Hub's lower limit. Docker Hub images come from `mirror.gcr.io` first, so the account matters only for images Google's cache lacks. Restart `deploy/kubelab-egress` after a change; its `render` log says whether the login is on. |

They live as sops files encrypted with age. The owner holds the age key. Apply them over SSH: `sops -d <file> | CONFIRM=prod ./deploy/platform.sh ssh prod k3s kubectl apply --server-side -f -`. Server-side apply keeps no plaintext copy in an annotation.

Use separate Object Storage credentials for archives (gateway) and backups (Postgres), each limited to its bucket.

## Restore Postgres

Backups: WAL continuously, a base backup daily at 03:00 UTC, kept 30 days, in the `kubelab-backups` bucket.

1. Scale the orchestrator and the web app to zero, so nothing writes.
2. Rename the old cluster's backup path, or restore into a new cluster name, so the new cluster does not archive over the old one.
3. Create a Cluster that bootstraps from the object store:

   ```yaml
   apiVersion: postgresql.cnpg.io/v1
   kind: Cluster
   metadata:
     name: kubelab-db-restore
   spec:
     instances: 1
     storage: { size: 20Gi }
     bootstrap:
       recovery:
         source: origin
         # recoveryTarget: { targetTime: '2026-12-04 21:00:00+00' }
     externalClusters:
       - name: origin
         plugin:
           name: barman-cloud.cloudnative-pg.io
           parameters:
             barmanObjectName: kubelab-backups
             serverName: kubelab-db
   ```

4. Point the `kubelab-db-app` Secret's `uri` at the new cluster, or rename the clusters once the data checks out.
5. Scale the web app up, then the orchestrator. The orchestrator's sweeper deletes lab servers without a live row, so check `SELECT count(*) FROM vm WHERE state <> 'deleted'` against the lab project's server list first. Two floors catch a wrong or empty database. The sweeper leaves servers it never had a row for when there are two or more of them (Servers and rows). The gateway's hourly prune of saved labs deletes none when two or more have no account and they outnumber the ones that have one (`prune of saved labs and evidence stopped` in the gateway log). A database that knows most of them gets no such stop.

Test this restore once before launch, into a throwaway cluster, and write the date here.

- 2026-12-05, rehearsal: `make restore-rehearsal` (kind, SeaweedFS as S3, the manifests from `deploy/platform/app` and the pinned add-ons). A base backup plus WAL restored with the manifest above: 1'010 of 1'010 rows. Run it again after a CloudNativePG or plugin upgrade.
- 2026-12-07, production: base backup plus WAL from `kubelab-backups` restored into a throwaway cluster on the production node. Row counts of all 34 tables matched the live database.

## System page

`/admin/system` answers "is everything OK right now?". Each yellow or red line links to its section here. The web app reads Postgres, the gateway's internal API and a status row the orchestrator writes every minute (`setting` key `orchestrator_status`). It has no Kubernetes access, so base backups are not on the page.

Below, `k` stands for `CONFIRM=prod ./deploy/platform.sh ssh prod k3s kubectl -n kubelab`.

### Web app

If the web app does not load: `k get pods`, `k logs deploy/kubelab-web`.

### Postgres

`k get cluster kubelab-db`, `k logs kubelab-db-1`. A lost database: [Restore Postgres](#restore-postgres).

### WAL archiving

Red: the last archive attempt failed, and a restore would lose every change since the last archived segment. `k get cluster kubelab-db -o jsonpath='{.status.conditions}'` shows the `ContinuousArchiving` condition and its message. A wrong or rotated key in `kubelab-backup-s3` is the usual cause; once the Secret is right, archiving resumes on its own. Yellow: no segment for 30 minutes. Check the same condition. "Off" is normal on the local and kind databases.

### Base backup

`k get backup` lists them. One should have completed in the last 26 hours; the smoke check warns otherwise. A failed one: `k describe backup <name>`. To take one now, apply a Backup with `spec: { cluster: { name: kubelab-db }, method: plugin, pluginConfiguration: { name: barman-cloud.cloudnative-pg.io } }`.

### Orchestrator

Red: no status row for 3 minutes. Nothing starts, stops or recycles labs, and the pool does not fill. `k get pods -l app.kubernetes.io/name=kubelab-orchestrator`, `k logs deploy/kubelab-orchestrator`. "No status" means it never ran against this database, or runs a release older than the page.

### Learner firewall

The orchestrator writes the learner firewall's rules every 5 minutes. Until that works it creates and rebuilds no VM; running labs go on. Look for `learner firewall not confirmed` in its log, and check the provider token in `kubelab-orchestrator`.

### New labs

The kill switch is on: the setting from the Overview page, or the kill file (`LAB_KILL_FILE`) in the orchestrator pod. Resume on Overview, and delete the file if one exists.

### Gateway

The web app cannot reach the gateway's internal API. Terminals, checks, saving and restoring labs all fail. `k logs deploy/kubelab-gateway`; from outside, `curl https://gateway.kubelab.ch/healthz`.

### Agent connections

Ready VMs whose agent has no connection to the gateway. None connected: learner VMs cannot reach the gateway. Check the gateway's DNS records and certificate, and the learner firewall. Some: those VMs hang. The reaper replaces silent warm VMs; a learner on a claimed one gets no terminal.

### Learner VMs

At the cap (`LAB_MAX_VMS`), new learners queue. Raise the cap in the overlay if that happens often. A VM in `deleting` for over 10 minutes: the provider delete hangs and the server keeps costing money. The reaper retries; look for `delete` errors in the orchestrator log.

### Warm pool

Yellow: fewer warm VMs than the target and none starting to refill them, while labs are not paused. The orchestrator starts a VM within seconds of a claim, so this means its fill stopped: the VM cap, provider errors or no capacity in the location. Look for `pool fill stopped` in the orchestrator log.

"Pool decisions" below the checks lists why: each create, refusal, rebuild and delete of the last 24 hours with its reason. A refusal names the cause (`vm_cap`, `cooldown`, `firewall`, `paused`).

### Failed lab starts

Fleet lists the errors of the last 24 hours. `no capacity`: a learner waited 10 minutes for a VM (see Warm pool and Learner VMs). Other errors: the orchestrator log around that time. The row is yellow while the newest failure is under an hour old, or while no lab got ready after it. Once a lab has started since, the row turns green and says how long ago the last failure was.

### Servers and rows

From the sweeper, every 5 minutes. An orphan is a server with this installation's label and no live VM row. The sweeper deletes it, but it should not exist: find out which row was lost or deleted early. Orphans not deleted: `sweep delete failed` in the orchestrator log, or `sweep refused`. The sweeper refuses servers this database never had a row for when there are two or more of them: that is the wrong database or one before its restore. It leaves those until the rows are there and still deletes the orphans it has a row for. The page says how many it left on purpose. Servers that really belong to no database go by hand, with the `hcloud` line below. A one-shot `lab sweep` that refuses exits 1 with the reason. "Last sweep stopped early": a database lookup failed mid-sweep, so the counts are incomplete; look for `sweep stopped` in the orchestrator log. A row without a server: someone deleted the server outside KubeLab, or the provider lost it. `hcloud --context kubelab-labs server list -l kubelab/managed-by=kubelab-prod` lists the servers.

## Lab alerts

The orchestrator checks the lab plane once a minute. It posts to Slack when a check turns red and once more when it turns green, never every minute. A failed post is retried the next minute. The message names the check and a count, nothing about learners or VMs.

Alerts need `LAB_ALERT_WEBHOOK` in the Secret `kubelab-orchestrator`: a Slack incoming webhook, https only. Without it they are off (dev, CI, kind). The URL is the secret, and nothing logs it. After you add or change it, restart `deploy/kubelab-orchestrator`. Its `orchestrator started` log line then says `alerts=true`.

This is the in-app column of ADR 0020. It does not notice a dead node or a dead orchestrator: then nothing posts, and only the Orchestrator line above turns red. After an orchestrator restart, a check that is still red posts again.

| Alert | Red when | First step |
|---|---|---|
| New lab VMs do not boot | 2 or more VMs reaped as never ready (boot or rebuild) in 30 minutes | Usually the snapshot: it fires without any learner online, because the warm pool keeps creating VMs. Pause new labs on Overview, since each failed boot costs a paid hour. Compare the orchestrator's `HCLOUD_IMAGE` with the last snapshot build. `HCLOUD_CONTEXT=kubelab-labs images/env/boot-check.sh <snapshot id>` says in a few minutes whether the image itself boots: the agent unit starts and k3s has a Ready node. It cannot see the gateway or the mirror. A red check relabels that snapshot, and the deploy then refuses it (to undo a wrong red: Production bootstrap, step 2). If the new snapshot is broken, build it again (`make snapshot VERSION=<version>`) and deploy with the new id, or deploy the previous release with its own snapshot from a checkout of its tag: the deploy refuses a snapshot built for another version. "Pool decisions" lists each `boot_failed`. |
| Labs do not start | labs of 3 or more learners ended with `did not start in time` or `cluster did not start` in 30 minutes | If VMs do not boot either, see the alert above. Otherwise check Gateway and Agent connections above, then `k logs deploy/kubelab-orchestrator \| grep -E 'cluster did not start\|restore'`. |
| Labs get no VM | a lab ended with `no capacity` in 30 minutes | A learner waited 10 minutes and got no VM. Fleet shows the VMs against the cap (`LAB_MAX_VMS`). Below the cap, the location is full or creates fail: `pool fill stopped` in the orchestrator log names the cause, and "Pool decisions" lists each refusal. "Provider calls fail" can be green meanwhile, because creates back off to one every 5 minutes. |
| Labs hang in stopping | a lab in `stopping` for more than 30 minutes | Release cannot finish. Look for `archive failed`, `recycle failed` or `stop not recorded` in the orchestrator log. A lab that waits for an archive slot can stay up to an hour; if the gateway's archive slots stay taken, check its log. |
| Servers without a record stay | the last sweep left 2 or more servers without a live VM row | They cost money and nothing uses them. "Servers and rows" on `/admin/system` has the count, and [Servers and rows](#servers-and-rows) says what to look for in the orchestrator log. |
| Provider calls fail | more than 5 failed provider calls in 15 minutes | `./deploy/platform.sh metrics prod \| grep kubelab_provider_errors_total` names the call (`create`, `rebuild`, `delete`, `list`, `firewall`). Check the provider's status page and the token in `kubelab-orchestrator`. Failed creates are often a location without capacity: `pool fill stopped` in the orchestrator log. |
| WAL archiving fails | the last attempt to archive a WAL segment failed | A restore would lose every change since the last archived segment. See [WAL archiving](#wal-archiving): the `ContinuousArchiving` condition names the error, and a wrong or rotated storage key is the usual cause. Green again after the next segment that goes through. |

The next seven count lines in the log store ([Logs](#logs), ADR 0024). They need `LAB_LOGS_URL`, which the platform overlay sets; the `orchestrator started` line then says `log_alerts=true`. The queries are in `services/lab/internal/orchestrator/alert.go`, and `make logs-test` runs each against planted lines. Open the search with `./deploy/platform.sh logs ENV` for the first steps. The orchestrator runs on the node it watches: who is root there can stop it before the next minute.

| Alert | Red when | First step |
|---|---|---|
| Login on the platform node | sshd accepted a login in the last 60 minutes | Every deploy and every `platform.sh` command logs in. It posts once when someone works on the node and turns green an hour after the last login. A second login while it is red posts nothing. If nobody worked on the node: `source:journal unit:ssh.service` shows the address and the first 8 characters of the key's fingerprint, `ident:sudo` and `source:audit` show what followed. A login you cannot explain means the key leaked: remove it from `/root/.ssh/authorized_keys`, then replace every Secret in [Secrets](#secrets). |
| Logins from several addresses | sshd accepted logins from 2 or more addresses in 60 minutes | Two people worked on the node, your own address changed, or someone else holds a key. `source:journal unit:ssh.service Accepted` lists the addresses. An address you cannot explain: as above. |
| Sign-in attempts fail | 20 or more requests to `/api/auth/` answered 400, 401, 403 or 429 in 15 minutes | Anyone can turn this red with 20 bad requests. `source:access path:~"^/api/auth/" status:~"^4" \| stats by (client, path) count() n` tells one client from many. One client guesses codes: the rate limit already slows it and a code works once. Check that none of its requests got a 200 (`client:<address> status:200`). Many clients: sign-in may be broken, so check `/admin/errors` and the mail provider. |
| Server errors | 10 or more responses with a 5xx status in 5 minutes, without the gateway's host and `/api/env/files` | A learner's own VM decides the status on those two, and the lab alerts above watch them. `source:access status:~"^5" \| stats by (router, path, status) count() n` names the route. Then read the web app: `namespace:kubelab container:web`. A few 502 during a deploy are the rollout. |
| Orchestrator errors | 5 or more ERROR lines of the orchestrator in 15 minutes, without the errors of one lab | `namespace:kubelab container:orchestrator ERROR`. Left out are `start ran past its deadline`, `restore failed`, `cluster did not start` and `archive failed`: one learner's broken lab logs those, and "Labs do not start" counts them by learner. |
| Out of memory | the kernel killed a process for memory in the last 60 minutes | `source:journal transport:kernel "Killed process"` names it. A pod over its limit restarts on its own: `kubectl get pods -A` shows which, and the limit or a leak is the cause. A kill outside a pod's limit means the node is short of memory. |
| Logs stopped arriving | the journal or the pod logs sent no line in 15 minutes, or the store has not answered for 5 minutes | [When no lines arrive](#when-no-lines-arrive). Until it is green, the six alerts above see nothing and keep their last state. One missed minute, such as a restart of the store, posts nothing. |

## Terminal tap

The gateway checks terminal lines and files saved in the editor against abuse rules (ADR 0026). The Secret `kubelab-tap-rules` is the switch: without it the tap is off. Switching it on needs the owner's go, and the privacy policy on the site must have the "Abuse check" paragraph first. The rules stay in the private ops repo.

The gateway reads the rules at start, so a changed or deleted Secret counts only after a restart. The restart drops open terminals for a few seconds, and the tabs reconnect.

Before you switch it on or change the rules, check that they load and match nothing in the courses:

```bash
TAP_RULES="$KUBELAB_OPS_DIR/tap/rules.json" go test -C services/lab -count=1 -run TestContent ./internal/tap
```

Then create or update the Secret, and restart:

```bash
kubectl create secret generic kubelab-tap-rules -n kubelab --from-file=rules.json="$KUBELAB_OPS_DIR/tap/rules.json" --dry-run=client -o yaml | CONFIRM=prod ./deploy/platform.sh ssh prod k3s kubectl apply --server-side -f -
```

```bash
CONFIRM=prod ./deploy/platform.sh ssh prod k3s kubectl -n kubelab rollout restart deploy/kubelab-gateway
```

The gateway's log says `terminal tap on`, and the metric `kubelab_gateway_tap_on` is 1. If the log says `terminal tap off: the rules do not load`, the same line names the broken rule. Terminals work meanwhile, unchecked. After a rebuild of the node, create the Secret again: it is not among the sops files.

To switch it off, delete the Secret, then restart the gateway with the command above:

```bash
CONFIRM=prod ./deploy/platform.sh ssh prod k3s kubectl -n kubelab delete secret kubelab-tap-rules
```

## Metrics

The orchestrator and the gateway serve Prometheus metrics on `9090` and `9091` (`LAB_METRICS_ADDR`, `off` turns them off). Locally and in kind they listen on the pod's loopback. On the platform node they listen on the pod's IPv4 for the scrape route (see [Alerts](#alerts)). NetworkPolicies admit only Traefik and the node: k3s enforces them for IPv4 only, so the listener has no IPv6 address. One scrape runs at a time. The gateway's public listener (8081) has no `/metrics`, and the smoke test checks that `https://gateway.<host>/metrics` answers 404.

```sh
./deploy/platform.sh metrics prod | grep '^kubelab_'          # orchestrator
./deploy/platform.sh metrics prod gateway | grep '^kubelab_'
```

The command port-forwards on the node, reads `/metrics` once and closes the forward. It changes nothing, so prod needs no `CONFIRM`. Locally, `make dev` serves the same on `localhost:9090` and `localhost:9091`.

The owner's Prometheus scrapes them (ADR 0020, [Alerts](#alerts)). The web app has no `/metrics`: the probe of `/healthz` and the error groups cover it.

| Metric | Labels | Meaning |
|---|---|---|
| `kubelab_vms` | state, size | VMs that are not deleted |
| `kubelab_pool_ready`, `kubelab_pool_target` | size | Idle ready VMs, and what the pool aims for |
| `kubelab_environments` | state | Requested, provisioning, ready and stopping environments |
| `kubelab_environment_ready_seconds` | | Histogram: request to ready |
| `kubelab_environment_failures_total` | reason | `no_capacity`, `cluster_start`, `assignment_log`, `restore`, `archive` |
| `kubelab_provider_errors_total` | op | `create`, `rebuild`, `delete`, `list`, `firewall` |
| `kubelab_reconcile_errors_total` | step | Failed reconcile steps |
| `kubelab_sweeper_deleted_total`, `kubelab_vms_reaped_total` | | Orphan servers deleted; VMs that never came up |
| `kubelab_learner_firewall_ok`, `kubelab_labs_paused` | | 0 or 1. Either one stops new VMs |
| `kubelab_gateway_agents`, `kubelab_gateway_terminals` | | Open agent connections and browser terminals |
| `kubelab_gateway_tap_on` | | 1 while the terminal tap has rules, else 0 ([Terminal tap](#terminal-tap)) |
| `kubelab_gateway_tap_hits_total`, `kubelab_gateway_tap_dropped_total` | | Lines that matched a rule; what the tap skipped to stay within its limits |
| `kubelab_gateway_scripts_total` | kind, result | kind: `check`, `setup`, `wait`, `archive`, `restore`, `other`. result: `ok`, `failed` (non-zero exit, e.g. a check that did not pass), `offline`, `error` |
| `kubelab_gateway_script_duration_seconds` | kind | Histogram: internal API request to the script's end |
| `kubelab_gateway_agent_rejected_total` | reason | `rate_source`, `rate_vm`, `bad_request`, `unknown_vm`, `address`, `bad_key`, `claim` |

Label values are fixed strings or plan sizes. A user, VM, environment, address or anything an agent sends never becomes a label, so a learner VM cannot create series. The orchestrator reads the VM, pool and environment counts from Postgres when `/metrics` is read. Counters and histograms start at zero when a pod restarts.

## Alerts

The owner's Prometheus scrapes the lab plane, Postgres and the node, probes the two health endpoints, and loads `deploy/alerts.yaml` (ADR 0020). It notices what the orchestrator's Slack alerts cannot: a dead node or app, a full disk, failed WAL archiving, an old base backup, an expiring certificate. `make alerts-test` unit-tests the rules, and CI runs it when they change.

### Scrape route

`https://gateway.<host>/scrape/<target>` with `orchestrator`, `gateway`, `postgres` and `node` (`deploy/platform/app/scrape.yaml`). Traefik rewrites each path to `/metrics`. Two things guard it, and both come from the private ops repository, encrypted with sops:

- the Middleware `scrape-from` in namespace `kubelab`: an `ipAllowList` with the scraper's egress addresses
- the Secret `kubelab-scrape` in namespace `kubelab`: basic auth, `printf %s "$pw" | htpasswd -niB <user>` lines under the key `users`

While either is missing, Traefik drops the route and it answers 404. From an address outside the list it answers 403, and without the password 401. The smoke test checks that every path refuses, also with a forged `X-Forwarded-For`, that the web pod cannot reach the orchestrator's or the gateway's metrics port over IPv4 or IPv6, and that the node exporter answers on the node but not from outside.

The node exporter (`deploy/platform/node-exporter.yaml`) runs on the host network, bound to the node's IPv4 on 9100. The cloud firewall keeps 9100 closed. Postgres serves CloudNativePG's metrics on 9187, including the Barman Cloud plugin's `barman_cloud_cloudnative_pg_io_last_available_backup_timestamp`.

### Scraper setup

On the owner's Prometheus, with the password from the ops repository:

```yaml
scrape_configs:
  - job_name: kubelab-orchestrator # one job per target: kubelab-gateway, kubelab-postgres and kubelab-node alike
    scrape_interval: 30s
    scheme: https
    metrics_path: /scrape/orchestrator
    basic_auth: { username: <user>, password_file: <file with the password> }
    static_configs: [{ targets: [gateway.kubelab.ch] }]
  - job_name: kubelab-probe
    metrics_path: /probe
    params: { module: [http_2xx] }
    static_configs: [{ targets: ['https://kubelab.ch/healthz', 'https://gateway.kubelab.ch/healthz'] }]
    relabel_configs:
      - { source_labels: [__address__], target_label: __param_target }
      - { source_labels: [__param_target], target_label: instance }
      - { target_label: __address__, replacement: <blackbox exporter> }
```

The job names matter: the rules select on them. Load `deploy/alerts.yaml` as a rule file. Alertmanager routes `severity: page` to on-call and `severity: ticket` to a channel or the `ops` label.

### What each alert means

| Alert | First step |
|---|---|
| KubeLabScrapeFails, KubeLabProbeFails | All targets and both probes down: the node. Check it in the Hetzner console. One target: `kubectl -n kubelab get pods`, then the pod's logs and `rollout restart` |
| KubeLabScrapeMissing | The scrape config on the owner's Prometheus changed or lost its password |
| KubeLabWALArchivingFails, KubeLabWALArchivingStale | `kubectl -n kubelab describe cluster kubelab-db`, then the Postgres pod's log. Usually the storage key in `kubelab-backup-s3` |
| KubeLabBackupStale | `kubectl -n kubelab get backup`: the last one's phase and error |
| KubeLabLearnerFirewallDown | Restart the orchestrator once. Then the orchestrator log and the provider token |
| KubeLabAgentsDisconnected | Restart the gateway once. Then its log, the gateway certificate and the learner firewall |
| KubeLabDiskFull | `df -h /`, then `k3s crictl rmi --prune` for old images and Postgres's WAL directory |
| KubeLabVMDeleteHangs | The sweep runs every 5 minutes. Look at the VM in the Hetzner console and the orchestrator log |
| KubeLabNoCapacity, KubeLabPoolBelowTarget | `/admin/system`: VM cap, provider errors and the pool log |
| KubeLabCertificateExpires | `kubectl get certificate,challenge -A` and the cert-manager log |

## Logs

One collector (Vector) reads every pod's log, Traefik's access log, the node's journal and the Kubernetes audit log. It redacts each line and writes it to one store (VictoriaLogs) on the node and to an archive bucket (ADR 0024). Nothing from inside a learner VM is collected, and no terminal input or output.

The first deploy with it restarts k3s once (audit log) and rolls Traefik once (access log, header limit), so open terminals reconnect. It also writes an 8 GiB file for the store. Later deploys change nothing on the node.

### Search

```sh
./deploy/platform.sh logs dev                # prod: CONFIRM=prod ./deploy/platform.sh logs prod
```

It tunnels the store's UI to `http://localhost:9428/select/vmui/` until Ctrl-C. The store has no public route and no login: who holds the node's SSH key can search. The lines hold client addresses, so treat what you read like the database.

Every line has `_time`, `_msg` and `source`. The other fields depend on the source:

| `source` | Fields | Example query |
|---|---|---|
| `pod` | `namespace`, `pod`, `container`, `stream` | `namespace:kubelab container:orchestrator ERROR` |
| `access` | `status`, `method`, `host`, `path`, `client`, `router` | `source:access status:~"^5"` |
| `journal` | `unit`, `transport`, `ident`, `priority` | `source:journal unit:ssh.service Accepted` |
| `audit` | `user`, `verb`, `resource`, `object`, `status`, `client` | `source:audit resource:secrets` |

An admin action in the web app is a pod line like `{"audit":"admin_ban","admin":"<id>"}`: search `container:web audit`. The row in the `event` table has the details. Pick the time range in the UI, or write it: `_time:1h source:access path:"/api/env"`. A count: add `| stats count() n`.

The fields come from where a line was read, so they can be trusted. The text of a line cannot: a visitor chooses what the web app logs about a bad request, and an attacker chooses the user name sshd logs. The UI shows it as text in every view, also with its Markdown and ANSI options on (checked 2026-12-08 with planted HTML).

The audit log holds what people did with the admin kubeconfig, and every shell or tunnel into a pod by anyone. The cluster's own parts and service accounts are left out, so a service account that reads a Secret leaves no line. The file on the node (`/var/lib/rancher/k3s/server/logs/audit.log`, root only, 30 days) also keeps each request's URL, and for a shell that is its command. The collector does not forward it.

### What is redacted

Tokens, keys, cookies, query strings, passwords in URLs, webhook URLs, sign-in codes, email addresses and a workshop code in a path become `[redacted]`, `[jwt]`, `[code]` or `[email]` before a line is stored or archived. Long hex strings and SSH key fingerprints keep their first 8 characters, so a container ID, an image digest or a key still matches across lines. A line the container runtime split at 16 KiB is joined first, so a secret across the cut is redacted whole. After redaction a value longer than 64 KiB is cut and ends in `[cut]`. An access line keeps 2 KiB of the path and 256 characters of the host, and Traefik refuses a request with more than 32 KiB of headers (431). The list is in `deploy/logs/vector.yaml`. `make logs-test` plants one fake secret of each shape and fails if any reaches the store or the archive. A new secret shape gets a rule and a planted example there.

### Retention, archive and restore

The store keeps 30 days and at most 5 GiB; at the limit it drops the oldest day early. The archive is the same redacted lines as gzipped JSON under `date=YYYY-MM-DD/` in the bucket `kubelab-ch-logs`, written every 5 minutes. It is on once the Secret `kubelab-logs-s3` exists. Bucket and key live in a project of their own (see [Secrets](#secrets)). The bucket's lifecycle rule deletes old objects. The privacy policy names 90 days for the archive copy. Set the rule once, one day under that, because it runs once a day:

```sh
aws --endpoint-url https://fsn1.your-objectstorage.com s3api put-bucket-lifecycle-configuration --bucket kubelab-ch-logs \
  --lifecycle-configuration '{"Rules":[{"ID":"expire","Status":"Enabled","Filter":{"Prefix":""},"Expiration":{"Days":89}}]}'
```

To search days the node no longer has, or after the node is lost, load them into a store on your machine:

```sh
aws --endpoint-url https://fsn1.your-objectstorage.com s3 cp --recursive s3://kubelab-ch-logs/date=2026-12-01/ restore/
docker run -d --name logs-restore -p 127.0.0.1:9429:9428 victoriametrics/victoria-logs:v1.55.0 -retentionPeriod=100y
gunzip -c restore/*.gz | curl -H 'Content-Type: application/stream+json' --data-binary @- \
  'http://localhost:9429/insert/jsonline?_stream_fields=source,namespace,container,unit'
```

Then open `http://localhost:9429/select/vmui/`. Without the `Content-Type` header the store answers 200 and stores nothing. Delete the container and `restore/` when done: they hold the same data as the archive. `make logs-test` runs these steps against a test bucket.

### When no lines arrive

The smoke test warns (`log lines of the last 5 minutes are searchable`). `k` here is `./deploy/platform.sh ssh ENV k3s kubectl -n kubelab-logs`.

- `k get pods`: both `vector` and `victorialogs` run.
- `k logs ds/vector`: an error per source or sink. `archive` errors mean the bucket or its key; search still works, and the archive misses the lines of that time.
- No `access` lines: `deploy/logs/node.sh` turns Traefik's access log on at every deploy and prints `node: WARN` when Traefik did not roll. `kubectl -n kube-system get helmchartconfig traefik -o yaml` shows `accessLog`.
- No `audit` lines: `ls -l /var/lib/rancher/k3s/server/logs/audit.log` on the node. The settings are in `/etc/rancher/k3s/config.yaml.d/kubelab-audit.yaml`, and k3s reads them at start. If k3s does not come back with them, `node.sh` removes the file, restarts k3s and stops the deploy.
- After a reboot the journal source starts with the new boot. Lines of the last seconds before the reboot can be missing from the store. They are still in the node's journal.

### When the disk fills

The store lives on its own 8 GiB filesystem, a file on the node mounted at `/var/lib/kubelab-logs-store` (`deploy/logs/node.sh`), so it cannot fill the disk Postgres writes to. It drops old days at 5 GiB and keeps the two newest above that. `df -h /var/lib/kubelab-logs-store` on the node shows how full it is. When the filesystem is full, the store takes no new lines. The collector keeps up to 256 MiB of lines for the store on the node (in `/var/lib/kubelab-logs`), then drops new ones and keeps reading and archiving; "Logs stopped arriving" fires after 5 minutes. If a flood of lines fills two days, find the source (`_time:1d | stats by (source, namespace, container, unit) count() n | sort by (n desc)`) and fix it. Then empty the store: `k -n kubelab-logs scale deploy/victorialogs --replicas=0`, on the node `rm -rf /var/lib/kubelab-logs-store/data/*`, and deploy again.

Without the mount, the store does not start: its volume is a directory inside the mounted file, and the deploy warns "the log store's filesystem is not mounted". `mount /var/lib/kubelab-logs-store` on the node mounts it from `/etc/fstab`. The archive keeps what the store drops. The collector's own state in `/var/lib/kubelab-logs` is a few kilobytes plus at most 256 MiB of lines the store has not taken yet.

## Load test

`make load-test` seeds load learners (`load-<n>@example.test`, local databases only) and runs `loadtest/k6.js` against the stack at `ORIGIN`. It uses k6 if installed, else the `grafana/k6` image. Web VUs use a session the seed made for their learner (signed with `BETTER_AUTH_SECRET`), then loop: dashboard, an exercise page, five `/api/env` polls 1.5 s apart. Lab VUs (`LAB_VUS`) start a small lab, poll until it is ready, prepare the exercise, run its checks three times and stop the lab.

Lab VUs need an orchestrator and a gateway of their own. Never start a second orchestrator against a database another one uses: both would claim the same VM rows. A separate database on the local Postgres works:

```sh
psql postgres://kubelab:kubelab@127.0.0.1:55433/kubelab -c 'CREATE DATABASE kubelab_load'
DATABASE_URL=postgres://kubelab:kubelab@127.0.0.1:55433/kubelab_load pnpm --filter web exec node scripts/migrate.ts
# web (node build) on 5185, gateway on 127.0.0.1:8185, orchestrator with LAB_OWNER=kubelab-load,
# LAB_GATEWAY_PUBLIC=http://host.docker.internal:8185 and its own LAB_KILL_FILE, then:
make load-test ORIGIN=http://localhost:5185 DATABASE_URL=postgres://kubelab:kubelab@127.0.0.1:55433/kubelab_load VUS=20 LAB_VUS=2
```

Run on 2026-12-05 on an M2 Pro laptop (Docker Desktop with 6 CPUs and 12 GB): the web app's production build (`node build`), gateway and orchestrator from this tree, the docker driver, `LAB_MAX_VMS=3`, `LAB_MIN_POOL=small=1`, the local Postgres. 20 web VUs and 2 lab VUs for 2 minutes made 1,725 requests (13 per second). None failed, and all 1,716 k6 assertions passed.

| Request | p95 | max |
|---|---|---|
| Sign-in | 415 ms | 418 ms |
| Dashboard (`/app`) | 86 ms | 90 ms |
| Exercise page | 31 ms | 39 ms |
| `GET /api/env` | 35 ms | 172 ms |
| `POST /api/env` (start a lab) | 67 ms | 67 ms |
| `POST /api/exercise/check` | 25 ms | 27 ms |
| Lab ready, start to ready (polled every 1.5 s) | 14.5 s | 15.2 s |

- Sign-in was the slowest request: Better Auth checked the password with scrypt, and all 22 sign-ins came in the first second. Passwords are gone since then (ADR 0011), and the load test no longer signs in.
- One lab claimed the warm pool VM and was ready 0.6 s after the claim. The other got a new container and took 14 s. Hetzner VMs boot slower than containers, so production start times are longer.
- The checks did not pass (nobody solved the exercise). They measure the round trip from the web app through the gateway to the agent: 4.5 ms per script at the gateway.
- The gateway refused one agent connect with `bad_key`: the old agent of a VM that was being rebuilt into the pool.
