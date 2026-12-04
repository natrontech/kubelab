# Service hello is a ClusterIP Service on port 8080
svc=$(kubectl get service hello -n dev2 -o json 2>/dev/null) || { echo "There is no Service hello in the namespace dev2."; exit 1; }
type=$(jq -r '.spec.type' <<<"$svc")
if [ "$type" != ClusterIP ]; then
  echo "Service hello has type $type, expected ClusterIP."
  exit 1
fi
if ! jq -e '[.spec.ports[] | select(.port == 8080)] | length > 0' <<<"$svc" >/dev/null; then
  echo "Service hello does not listen on port 8080."
  exit 1
fi
echo "Service hello is a ClusterIP Service on port 8080."
