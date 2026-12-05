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

Traefik is the only proxy hop. Its Service uses `externalTrafficPolicy: Local`, so the web app and the gateway see client addresses. Do not put a Hetzner Load Balancer in front: the gateway would see the balancer's address and refuse every agent. The gateway's Ingress routes only `/agent`, `/term` and `/healthz`.

## Dev node

The same overlay on a throwaway node, with real learner VMs, all in the `kubelab` project. Names are on sslip.io, so dev needs no DNS.

1. `make snapshot VERSION=dev-1` once (needs `HCLOUD_TOKEN` of the `kubelab` project).
2. `make platform-up`: node, firewalls and SSH key (`~/.ssh/kubelab-dev`).
3. `make deploy`: builds the images on the node from this tree, applies `deploy/dev`, waits and runs the smoke checks. On failure it rolls the apps back.
4. `make platform-test`: one exercise in a real learner VM.
5. `./deploy/platform.sh mail dev` opens Mailpit on localhost:8025. `./deploy/platform.sh ssh dev k3s kubectl get pods -A` runs kubectl on the node.
6. `make platform-down` when done: the node costs money every started hour.

## Upgrades

`make platform-upgrade` installs package updates, moves k3s to the version pinned in `deploy/platform/cloud-init.yaml`, reboots if the kernel asks for it and runs the smoke checks. Run it on dev first, then with `CONFIRM=prod ... ENV=prod`. When and in which order: `docs/runbooks/maintenance.md`.

## Production bootstrap

1. Create two Hetzner projects, one for the node and one for learner VMs, and an hcloud context for each: `hcloud context create kubelab-platform`, `hcloud context create kubelab-labs`.
2. Build the learner snapshot for the release: `make snapshot VERSION=x.y.z` with the `kubelab-labs` token. Note its id.
3. `CONFIRM=prod make platform-up ENV=prod`. It prints the IPv4, the gateway address (`<prefix>::1`) and the egress address (`<prefix>::2`).
4. DNS: `kubelab.ch`, `gateway.kubelab.ch` and `mirror.kubelab.ch` get an A record for the IPv4 and an AAAA record for `<prefix>::1`. cert-manager answers the mirror's HTTP challenge through Traefik; learner VMs resolve the mirror to `<prefix>::2` through the split DNS.
5. Apply the Secrets (next section).
6. `CONFIRM=prod VERSION=x.y.z HCLOUD_IMAGE=<snapshot id> make deploy ENV=prod`. It fills the addresses, the snapshot and the learner firewall into the overlay, applies it, waits and runs the smoke checks.

Checks the script does not cover:

- The web app's logs show real client addresses, not `10.42.x.x`.
- `./deploy/platform.sh ssh prod ss -ltnp` shows no listener on `[<prefix>::2]`: the egress Service owns that address.
- `kubectl -n kubelab get cluster,backup` shows a healthy cluster and, after 03:00 UTC, a completed backup.

## Secrets

The overlay expects these Secrets and never contains them:

| Namespace | Secret | Keys |
|---|---|---|
| kubelab | kubelab-web | see `deploy/base/kustomization.yaml` |
| kubelab | kubelab-gateway | LAB_INTERNAL_TOKEN, LAB_TERMINAL_SECRET, S3_ACCESS_KEY, S3_SECRET_KEY |
| kubelab | kubelab-orchestrator | LAB_INTERNAL_TOKEN, HCLOUD_TOKEN (the `kubelab-labs` project) |
| kubelab | kubelab-backup-s3 | ACCESS_KEY_ID, ACCESS_SECRET_KEY |

They live as sops files encrypted with age. The owner holds the age key. Apply them over SSH: `sops -d <file> | ./deploy/platform.sh ssh prod k3s kubectl apply --server-side -f -`. Server-side apply keeps no plaintext copy in an annotation.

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
5. Scale the web app up, then the orchestrator. The orchestrator's sweeper deletes lab servers without a live row, so check `SELECT count(*) FROM vm WHERE state <> 'deleted'` against the lab project's server list first.

Test this restore once before launch, into a throwaway cluster, and write the date here.
