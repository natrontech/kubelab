# Seven replicas are running
out=$(kubectl get deployment continents -n earth -o jsonpath='{.spec.replicas}|{.status.readyReplicas}' 2>/dev/null)
IFS="|" read -r want ready <<<"$out"
if [ "$want" != 7 ]; then
  echo "Deployment continents asks for ${want:-no} replicas, expected 7."
  exit 1
fi
if [ "${ready:-0}" != 7 ]; then
  echo "${ready:-0} of 7 replicas are ready."
  exit 1
fi
echo "All 7 replicas are ready."
