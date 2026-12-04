# Pod messenger runs with a memory request
pod=$(kubectl get pod messenger -n test -o json 2>/dev/null) || { echo "The pod messenger is missing from the namespace test."; exit 1; }
if ! jq -e 'all(.spec.containers[]; .resources.requests.memory != null)' <<<"$pod" >/dev/null; then
  echo "The container has no memory request. Keep a request that fits the node."
  exit 1
fi
if ! jq -e '(.status.containerStatuses // []) as $s | ($s | length) > 0 and all($s[]; .ready)' <<<"$pod" >/dev/null; then
  phase=$(jq -r '.status.phase' <<<"$pod")
  echo "The pod messenger is $phase and not ready yet."
  exit 1
fi
echo "The pod messenger runs with a memory request."
