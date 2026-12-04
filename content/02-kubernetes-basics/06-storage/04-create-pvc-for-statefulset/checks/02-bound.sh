# Pod webservice-0 runs with its own bound claim
phase=$(kubectl get pvc data-webservice-0 -n stateful-app -o jsonpath='{.status.phase}' 2>/dev/null)
if [ "$phase" != Bound ]; then
  echo "The claim data-webservice-0 is ${phase:-missing}, expected Bound."
  exit 1
fi
pod=$(kubectl get pod webservice-0 -n stateful-app -o json 2>/dev/null) || { echo "The pod webservice-0 does not exist."; exit 1; }
if ! jq -e 'any(.spec.volumes[]?; .persistentVolumeClaim.claimName == "data-webservice-0")' <<<"$pod" >/dev/null; then
  echo "The pod webservice-0 does not use the claim data-webservice-0 yet."
  exit 1
fi
if ! jq -e '(.status.containerStatuses // []) as $s | ($s | length) > 0 and all($s[]; .ready)' <<<"$pod" >/dev/null; then
  echo "The pod webservice-0 is not ready yet."
  exit 1
fi
echo "The pod webservice-0 runs with the bound claim data-webservice-0."
