# Pod storage-pod runs with the claim mounted at /data
pod=$(kubectl get pod storage-pod -n storage-app -o json 2>/dev/null) || { echo "There is no pod storage-pod in the namespace storage-app."; exit 1; }
vol=$(jq -r 'first(.spec.volumes[]? | select(.persistentVolumeClaim.claimName == "data") | .name) // ""' <<<"$pod")
if [ -z "$vol" ]; then
  echo "The pod storage-pod has no volume that uses the claim data."
  exit 1
fi
if ! jq -e --arg v "$vol" 'any(.spec.containers[].volumeMounts[]?; .name == $v and (.mountPath == "/data" or .mountPath == "/data/"))' <<<"$pod" >/dev/null; then
  echo "No container mounts the claim at /data."
  exit 1
fi
if ! jq -e '(.status.containerStatuses // []) as $s | ($s | length) > 0 and all($s[]; .ready)' <<<"$pod" >/dev/null; then
  echo "The pod storage-pod is not running. busybox exits at once unless it gets a long-running command such as sleep."
  exit 1
fi
echo "The pod storage-pod runs with the claim mounted at /data."
