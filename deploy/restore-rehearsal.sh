#!/usr/bin/env bash
# Rehearses docs/runbooks/platform.md "Restore Postgres" in a throwaway kind
# cluster: the production Cluster and ObjectStore from deploy/platform/app,
# SeaweedFS as S3, a base backup plus WAL, then a restore into a new cluster.
# Run it after a CloudNativePG or Barman plugin upgrade. Needs kind and helm;
# your kubeconfig and Helm repositories are never read or written.
set -euo pipefail
repo=$(cd "$(dirname "$0")/.." && pwd)
dir=$(mktemp -d)
export KUBECONFIG=$dir/kubeconfig
# Its own Helm repo list and cache: yours is never read or written.
export HELM_REPOSITORY_CONFIG=$dir/helm/repositories.yaml HELM_REPOSITORY_CACHE=$dir/helm/cache HELM_CACHE_HOME=$dir/helm/cachehome
mkdir -p "$dir/helm/cache"
name=kubelab-restore
k() { kubectl -n kubelab "$@"; }
log() { echo "[$(date -u +%H:%M:%S)] $*"; }
psql_on() { k exec "$1-1" -c postgres -- psql -U postgres -d kubelab -tAc "$2"; }
trap 'kind delete cluster --name "$name" >/dev/null 2>&1; rm -rf "$dir"' EXIT
kind create cluster --name "$name" >/dev/null 2>&1
log "add-ons at the versions in deploy/platform/system.yaml"
ver() { awk -v c="$1" '$1=="chart:" && $2==c {f=1} f && $1=="version:" {print $2; exit}' "$repo/deploy/platform/system.yaml"; }
helm install cert-manager cert-manager --repo https://charts.jetstack.io --version "$(ver cert-manager)" -n cert-manager --create-namespace --set crds.enabled=true --wait >/dev/null
helm install cnpg cloudnative-pg --repo https://cloudnative-pg.github.io/charts --version "$(ver cloudnative-pg)" -n cnpg-system --create-namespace --wait >/dev/null
helm install plugin-barman-cloud plugin-barman-cloud --repo https://cloudnative-pg.github.io/charts --version "$(ver plugin-barman-cloud)" -n cnpg-system --wait >/dev/null
kubectl create namespace kubelab >/dev/null
log "S3 (SeaweedFS) and the bucket"
k apply -f - >/dev/null <<'Y'
apiVersion: apps/v1
kind: Deployment
metadata: { name: s3 }
spec:
  selector: { matchLabels: { app: s3 } }
  template:
    metadata: { labels: { app: s3 } }
    spec:
      containers:
        - name: s3
          image: chrislusf/seaweedfs:latest
          args: [server, -s3, -dir=/data, -s3.port=9000]
---
apiVersion: v1
kind: Service
metadata: { name: s3 }
spec: { selector: { app: s3 }, ports: [{ port: 9000 }] }
Y
k rollout status deploy/s3 --timeout=180s >/dev/null
for i in $(seq 30); do k run mkbucket-$i --rm -i --restart=Never --image=curlimages/curl -- -sf -X PUT http://s3:9000/kubelab-backups >/dev/null 2>&1 && break; sleep 3; done
k create secret generic kubelab-backup-s3 --from-literal=ACCESS_KEY_ID=any --from-literal=ACCESS_SECRET_KEY=any >/dev/null
# As in production (deploy/platform/app/namespace.yaml): Postgres and its backup sidecar must pass.
kubectl label namespace kubelab pod-security.kubernetes.io/enforce=restricted >/dev/null
log "production Cluster and ObjectStore, endpoint pointed at SeaweedFS"
sed -e 's#https://fsn1.your-objectstorage.com#http://s3.kubelab.svc:9000#' -e 's#size: 20Gi#size: 1Gi#' "$repo/deploy/platform/app/postgres.yaml" | k apply -f - >/dev/null
k wait cluster/kubelab-db --for=condition=Ready --timeout=600s >/dev/null
psql_on kubelab-db "create table probe (id int); insert into probe select generate_series(1,1000);" >/dev/null
log "base backup"
k apply -f - >/dev/null <<'Y'
apiVersion: postgresql.cnpg.io/v1
kind: Backup
metadata: { name: rehearsal }
spec:
  cluster: { name: kubelab-db }
  method: plugin
  pluginConfiguration: { name: barman-cloud.cloudnative-pg.io }
Y
for i in $(seq 120); do p=$(k get backup rehearsal -o jsonpath='{.status.phase}'); [ "$p" = completed ] && break; [ "$p" = failed ] && { k get backup rehearsal -o yaml | tail -20; exit 1; }; sleep 5; done
log "backup phase: $p"
log "rows after the backup, then a WAL switch"
# Separate commands: psql -c runs a multi-statement string as one transaction.
psql_on kubelab-db "insert into probe select generate_series(1001,1010)" >/dev/null
seg=$(psql_on kubelab-db "select pg_walfile_name(pg_current_wal_lsn())")
psql_on kubelab-db "select pg_switch_wal()" >/dev/null
for i in $(seq 60); do a=$(psql_on kubelab-db "select coalesce(last_archived_wal, '') from pg_stat_archiver"); [[ "$a" > "$seg" || "$a" == "$seg" ]] && break; sleep 3; done
log "WAL $seg archived (last archived: $a)"
want=$(psql_on kubelab-db "select count(*) from probe")
log "origin has $want rows"
log "restore with the manifest from the runbook"
awk '/^   ```yaml/{f=1;next} /^   ```/{f=0} f' "$repo/docs/runbooks/platform.md" | sed -e 's/^   //' -e 's/size: 20Gi/size: 1Gi/' | k apply -f - >/dev/null
k wait cluster/kubelab-db-restore --for=condition=Ready --timeout=900s >/dev/null || { k get cluster kubelab-db-restore -o yaml | tail -30; k get pods; exit 1; }
got=$(psql_on kubelab-db-restore "select count(*) from probe")
log "restore has $got rows"
[ "$got" = "$want" ] && log "RESULT ok: restore matches ($got rows)" || { log "RESULT mismatch: want $want, got $got"; exit 1; }
