# Job update-web runs a command in busybox:1.37
c=$(kubectl get job update-web -n updates-dev -o json 2>/dev/null | jq -c '.spec.template.spec.containers[0] // empty')
if [ -z "$c" ]; then
  echo "Job update-web does not exist in namespace updates-dev."
  exit 1
fi
image=$(echo "$c" | jq -r .image)
if ! [[ "$image" =~ ^(docker\.io/)?(library/)?busybox:1\.37$ ]]; then
  echo "The Job uses image '$image', expected busybox:1.37."
  exit 1
fi
if [ "$(echo "$c" | jq '(.command // []) + (.args // []) | length')" = "0" ]; then
  echo "The container has no command or args."
  exit 1
fi
echo "Job update-web runs a command in busybox:1.37."
