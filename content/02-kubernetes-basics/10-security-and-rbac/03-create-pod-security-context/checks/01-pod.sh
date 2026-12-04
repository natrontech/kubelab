# Pod lion runs nginxinc/nginx-unprivileged:1.29-alpine
IFS='|' read -r image phase < <(kubectl get pod lion -n zoo -o jsonpath='{.spec.containers[0].image}|{.status.phase}' 2>/dev/null)
if [ -z "$image" ]; then
  echo "Pod lion does not exist in namespace zoo."
  exit 1
fi
if ! [[ "$image" =~ ^(docker\.io/)?nginxinc/nginx-unprivileged:1\.29-alpine$ ]]; then
  echo "Pod lion uses image '$image', expected nginxinc/nginx-unprivileged:1.29-alpine."
  exit 1
fi
if [ "$phase" != "Running" ]; then
  echo "Pod lion is $phase, not Running."
  exit 1
fi
echo "Pod lion runs nginxinc/nginx-unprivileged:1.29-alpine."
