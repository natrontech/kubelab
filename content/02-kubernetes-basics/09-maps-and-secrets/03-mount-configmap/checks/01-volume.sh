# Pod simple-pod mounts the ConfigMap at /data
pod=$(kubectl get pod simple-pod -n pink -o json 2>/dev/null)
if [ -z "$pod" ]; then
  echo "Pod simple-pod does not exist in namespace pink."
  exit 1
fi
vol=$(echo "$pod" | jq -r '[.spec.volumes[]? | select(.configMap.name == "web-server-data") | .name][0] // empty')
if [ -z "$vol" ]; then
  echo "The Pod has no volume for the ConfigMap web-server-data."
  exit 1
fi
if ! echo "$pod" | jq -e --arg v "$vol" 'any(.spec.containers[].volumeMounts[]?; .name == $v and .mountPath == "/data")' >/dev/null; then
  echo "No container mounts the volume $vol at /data."
  exit 1
fi
echo "Pod simple-pod mounts the ConfigMap at /data."
