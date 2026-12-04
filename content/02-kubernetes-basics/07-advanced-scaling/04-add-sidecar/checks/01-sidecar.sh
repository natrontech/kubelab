# The Pod has a container count-log-2 that mounts /var/log
pod=$(kubectl get pod counter -n counting-service -o json 2>/dev/null)
if [ -z "$pod" ]; then
  echo "Pod counter does not exist in namespace counting-service."
  exit 1
fi
# Accept a regular container or a native sidecar (init container with restartPolicy Always).
c=$(echo "$pod" | jq -c '[.spec.containers[], ((.spec.initContainers // [])[] | select(.restartPolicy == "Always"))] | map(select(.name == "count-log-2")) | .[0] // empty')
if [ -z "$c" ]; then
  echo "The Pod has no container named count-log-2."
  exit 1
fi
vol=$(echo "$pod" | jq -r '.spec.containers[] | select(.name == "count") | .volumeMounts[] | select(.mountPath == "/var/log") | .name')
if ! echo "$c" | jq -e --arg v "$vol" '.volumeMounts // [] | any(.name == $v and .mountPath == "/var/log")' >/dev/null; then
  echo "count-log-2 does not mount the volume $vol at /var/log."
  exit 1
fi
echo "count-log-2 exists and mounts /var/log."
