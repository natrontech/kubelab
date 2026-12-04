# Pod simple-pod mounts the Secret at /secret
pod=$(kubectl get pod simple-pod -n purple -o json 2>/dev/null)
if [ -z "$pod" ]; then
  echo "Pod simple-pod does not exist in namespace purple."
  exit 1
fi
vol=$(echo "$pod" | jq -r '[.spec.volumes[]? | select(.secret.secretName == "web-server-secrets") | .name][0] // empty')
if [ -z "$vol" ]; then
  echo "The Pod has no volume for the Secret web-server-secrets."
  exit 1
fi
if ! echo "$pod" | jq -e --arg v "$vol" 'any(.spec.containers[].volumeMounts[]?; .name == $v and .mountPath == "/secret")' >/dev/null; then
  echo "No container mounts the volume $vol at /secret."
  exit 1
fi
echo "Pod simple-pod mounts the Secret at /secret."
