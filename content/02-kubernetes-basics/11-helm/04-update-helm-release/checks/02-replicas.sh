# The Deployment runs 2 ready replicas
IFS='|' read -r want ready < <(kubectl get deployment my-blog-podinfo -n blog -o jsonpath='{.spec.replicas}|{.status.readyReplicas}' 2>/dev/null)
if [ "$want" != "2" ]; then
  echo "The Deployment asks for '${want:-no}' replicas, expected 2."
  exit 1
fi
if [ "${ready:-0}" != "2" ]; then
  echo "${ready:-0} of 2 replicas are ready."
  exit 1
fi
echo "The Deployment runs 2 ready replicas."
