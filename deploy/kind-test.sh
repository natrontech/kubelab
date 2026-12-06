#!/usr/bin/env bash
# Deploys KubeLab to a throwaway kind cluster and tests it end to end: pods
# start, migrations run, pages render, and one exercise runs in a real lab VM
# through the in-cluster gateway and orchestrator. KEEP=1 keeps the cluster.
set -euo pipefail
cd "$(dirname "$0")/.."
name=kubelab-test
ctx=kind-$name
k() { kubectl --context "$ctx" -n kubelab "$@"; }

cleanup() {
  docker ps -aq --filter label=kubelab/managed-by=kubelab-kind | xargs -r docker rm -f >/dev/null
  [ "${KEEP:-}" = 1 ] || kind delete cluster --name "$name"
}
trap cleanup EXIT

# Lab VMs dial host.docker.internal:30081. Native Linux Docker maps that name to the
# bridge gateway, not loopback: there the gateway port listens on that address too.
dup=''
if [ "$(uname -s)" = Linux ]; then
  gw=$(docker network inspect bridge -f '{{(index .IPAM.Config 0).Gateway}}')
  dup="s/^\(.*containerPort: 30081.*listenAddress: \)127\.0\.0\.1 }\$/&\n\1$gw }/"
fi
[ -z "$dup" ] || sed "$dup" deploy/kind/kind.yaml | grep -q "listenAddress: $gw }" ||
  { echo "deploy/kind/kind.yaml: no 30081 mapping on 127.0.0.1 to copy for $gw" >&2; exit 1; }
kind get clusters | grep -qx "$name" ||
  kind create cluster --name "$name" --config <(sed "$dup" deploy/kind/kind.yaml)
docker build -q -f apps/web/Dockerfile -t kubelab-web:kind . >/dev/null
docker build -q -f services/lab/Dockerfile -t kubelab-lab:kind . >/dev/null
docker build -q -f services/lab/Dockerfile --target docker-driver -t kubelab-lab-docker:kind . >/dev/null
docker image inspect kubelab-env:dev >/dev/null 2>&1 || make env-image
kind load docker-image --name "$name" kubelab-web:kind kubelab-lab:kind kubelab-lab-docker:kind

echo "== apply (warnings list pods that break the restricted profile)"
kubectl --context "$ctx" apply -k deploy/kind 2>&1 | grep -i warning || true
for d in kubelab-db; do k rollout status statefulset/$d --timeout=120s; done
for d in kubelab-web kubelab-gateway kubelab-orchestrator; do k rollout status deploy/$d --timeout=180s; done

echo "== pages"
fail=0
for p in /healthz / /courses /pricing /signup /login /legal/privacy; do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:30080$p")
  echo "$code $p"; [ "$code" = 200 ] || fail=1
done
code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:30081/healthz)
echo "$code gateway /healthz"; [ "$code" = 200 ] || fail=1
[ $fail = 0 ] || { k logs deploy/kubelab-web --tail=50; exit 1; }

echo "== one exercise in a real lab"
DATABASE_URL=postgres://kubelab:kubelab@127.0.0.1:30432/kubelab \
LAB_GATEWAY_API=http://127.0.0.1:30081 LAB_INTERNAL_TOKEN=kind-internal-token \
  pnpm --filter web exec node scripts/content-test.ts "${EX:-kubernetes-basics/introduction/get-kubectl-version}" \
  || { k logs deploy/kubelab-orchestrator --tail=50; k logs deploy/kubelab-gateway --tail=50; exit 1; }
echo "kind test passed"
