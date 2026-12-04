# Deployment debugger runs with an emptyDir at /data
dep=$(kubectl get deployment debugger -n dev-team -o json 2>/dev/null) || { echo "There is no Deployment debugger in the namespace dev-team."; exit 1; }
image=$(jq -r '.spec.template.spec.containers[0].image' <<<"$dep")
if [ "$image" != busybox:1.37 ] && [ "$image" != docker.io/library/busybox:1.37 ]; then
  echo "Deployment debugger uses $image, expected busybox:1.37."
  exit 1
fi
vol=$(jq -r 'first(.spec.template.spec.volumes[]? | select(.emptyDir != null) | .name) // ""' <<<"$dep")
if [ -z "$vol" ]; then
  echo "Deployment debugger has no emptyDir volume."
  exit 1
fi
if ! jq -e --arg v "$vol" 'any(.spec.template.spec.containers[].volumeMounts[]?; .name == $v and (.mountPath == "/data" or .mountPath == "/data/"))' <<<"$dep" >/dev/null; then
  echo "The emptyDir volume $vol is not mounted at /data."
  exit 1
fi
if [ "$(jq -r '.status.readyReplicas // 0' <<<"$dep")" -lt 1 ]; then
  echo "Deployment debugger has no ready pod. busybox exits at once unless it gets a long-running command."
  exit 1
fi
echo "Deployment debugger runs with an emptyDir volume at /data."
