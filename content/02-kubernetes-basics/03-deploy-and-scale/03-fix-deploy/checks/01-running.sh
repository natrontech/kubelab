# Deployment cold runs 3 ready replicas
out=$(kubectl get deployment cold -n winter -o jsonpath='{.spec.replicas}|{.spec.paused}|{.status.readyReplicas}' 2>/dev/null)
if [ -z "$out" ]; then
  echo "The Deployment cold is missing from the namespace winter."
  exit 1
fi
IFS="|" read -r want paused ready <<<"$out"
if [ "$paused" = true ]; then
  echo "The Deployment cannot roll out yet. Find out why."
  exit 1
fi
if [ "$want" != 3 ] || [ "${ready:-0}" != 3 ]; then
  echo "${ready:-0} of 3 replicas are ready."
  exit 1
fi
echo "Deployment cold runs 3 ready replicas."
