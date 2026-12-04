# Deployment hot runs 3 ready replicas
out=$(kubectl get deployment hot -n summer -o jsonpath='{.spec.replicas}|{.status.replicas}|{.status.readyReplicas}' 2>/dev/null)
if [ -z "$out" ]; then
  echo "The Deployment hot is missing from the namespace summer."
  exit 1
fi
IFS="|" read -r want have ready <<<"$out"
if [ "$want" != 3 ]; then
  echo "Deployment hot asks for $want replicas, expected 3."
  exit 1
fi
if [ "${have:-0}" != 3 ] || [ "${ready:-0}" != 3 ]; then
  echo "Deployment hot has ${have:-0} pods, ${ready:-0} of them ready. Expected 3 ready pods."
  exit 1
fi
echo "Deployment hot runs 3 ready replicas."
