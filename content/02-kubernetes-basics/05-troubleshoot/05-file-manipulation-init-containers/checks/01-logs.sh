# The main container prints the file
if ! kubectl get pod snow -n winter >/dev/null 2>&1; then
  echo "The pod snow is missing from the namespace winter."
  exit 1
fi
for c in prepare-file process-file; do
  if ! kubectl get pod snow -n winter -o json | jq -e --arg c "$c" 'any((.spec.initContainers // [])[], .spec.containers[]; .name == $c)' >/dev/null; then
    echo "The container $c is missing. Keep both containers."
    exit 1
  fi
done
logs=$(kubectl logs snow -n winter -c process-file 2>/dev/null)
if [ "$logs" = "Snowflakes are unique!" ]; then
  echo "process-file prints: $logs"
  exit 0
fi
echo "process-file does not print 'Snowflakes are unique!' yet."
exit 1
