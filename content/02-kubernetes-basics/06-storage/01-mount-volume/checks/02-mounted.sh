# The file is mounted at /data/access.log in the running pod
pod=$(kubectl get pod logger -n logs -o json 2>/dev/null) || { echo "The pod logger is missing from the namespace logs."; exit 1; }
c=$(jq -r 'first(.spec.containers[] | select(any(.volumeMounts[]?; .name == "logger-volume" and .mountPath == "/data/access.log")) | .name) // ""' <<<"$pod")
if [ -z "$c" ]; then
  echo "No container mounts logger-volume at /data/access.log."
  exit 1
fi
if ! jq -e '(.status.containerStatuses // []) as $s | ($s | length) > 0 and all($s[]; .ready)' <<<"$pod" >/dev/null; then
  echo "The pod logger is not ready yet."
  exit 1
fi
if ! kubectl exec logger -n logs -c "$c" -- test -f /data/access.log 2>/dev/null; then
  echo "/data/access.log is not a file inside the container $c."
  exit 1
fi
echo "The container $c sees the host file at /data/access.log."
