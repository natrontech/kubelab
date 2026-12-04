# Pod mapper runs with a 400Mi memory limit
pod=$(kubectl get pod mapper -n test2 -o json 2>/dev/null) || { echo "There is no pod mapper in the namespace test2."; exit 1; }
limit=$(jq -r '.spec.containers[0].resources.limits.memory // "none"' <<<"$pod")
if [ "$limit" != 400Mi ]; then
  echo "The pod mapper has the memory limit $limit, expected 400Mi."
  exit 1
fi
if ! jq -e '(.status.containerStatuses // []) as $s | ($s | length) > 0 and all($s[]; .ready)' <<<"$pod" >/dev/null; then
  echo "The pod mapper is not ready yet."
  exit 1
fi
echo "The pod mapper runs with a 400Mi memory limit."
