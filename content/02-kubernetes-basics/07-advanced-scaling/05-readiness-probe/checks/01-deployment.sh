# Deployment web runs 2 ready replicas of nginx:1.29-alpine
IFS='|' read -r want ready image < <(kubectl get deployment web -n web-services -o jsonpath='{.spec.replicas}|{.status.readyReplicas}|{.spec.template.spec.containers[0].image}' 2>/dev/null)
if [ -z "$want" ]; then
  echo "Deployment web does not exist in namespace web-services."
  exit 1
fi
if ! [[ "$image" =~ ^(docker\.io/)?(library/)?nginx:1\.29-alpine$ ]]; then
  echo "The Deployment uses image '$image', expected nginx:1.29-alpine."
  exit 1
fi
if [ "$want" != "2" ] || [ "${ready:-0}" != "2" ]; then
  echo "${ready:-0} of ${want} replicas are ready, expected 2 of 2."
  exit 1
fi
echo "2 replicas of nginx:1.29-alpine are ready."
