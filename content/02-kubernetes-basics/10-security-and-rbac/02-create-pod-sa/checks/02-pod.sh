# Pod fly runs nginx:1.29-alpine as ServiceAccount bird
IFS='|' read -r sa image phase < <(kubectl get pod fly -n sky -o jsonpath='{.spec.serviceAccountName}|{.spec.containers[0].image}|{.status.phase}' 2>/dev/null)
if [ -z "$image" ]; then
  echo "Pod fly does not exist in namespace sky."
  exit 1
fi
if ! [[ "$image" =~ ^(docker\.io/)?(library/)?nginx:1\.29-alpine$ ]]; then
  echo "Pod fly uses image '$image', expected nginx:1.29-alpine."
  exit 1
fi
if [ "$sa" != "bird" ]; then
  echo "Pod fly runs as ServiceAccount '${sa:-default}', expected bird."
  exit 1
fi
if [ "$phase" != "Running" ]; then
  echo "Pod fly is $phase, not Running."
  exit 1
fi
echo "Pod fly runs as ServiceAccount bird."
