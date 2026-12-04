# Pod clock runs nginx:1.29-alpine
IFS='|' read -r image phase < <(kubectl get pod clock -n time -o jsonpath='{.spec.containers[0].image}|{.status.phase}' 2>/dev/null)
if [ -z "$image" ]; then
  echo "Pod clock does not exist in namespace time."
  exit 1
fi
if ! [[ "$image" =~ ^(docker\.io/)?(library/)?nginx:1\.29-alpine$ ]]; then
  echo "Pod clock uses image '$image', expected nginx:1.29-alpine."
  exit 1
fi
if [ "$phase" != "Running" ]; then
  echo "Pod clock is $phase, not Running."
  exit 1
fi
echo "Pod clock runs nginx:1.29-alpine."
