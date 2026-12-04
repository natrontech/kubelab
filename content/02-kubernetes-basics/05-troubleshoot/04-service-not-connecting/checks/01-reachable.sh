# Service frontend returns HTTP 200
ip=$(kubectl get service frontend -n images -o jsonpath='{.spec.clusterIP}' 2>/dev/null)
if [ -z "$ip" ]; then
  echo "The Service frontend is missing from the namespace images."
  exit 1
fi
ready=$(kubectl get endpointslices -n images -l kubernetes.io/service-name=frontend -o json \
  | jq '[.items[].endpoints[]? | select(.conditions.ready)] | length')
if [ "${ready:-0}" -lt 1 ]; then
  echo "The Service frontend has no endpoints: its selector matches no ready pod."
  exit 1
fi
code=$(curl -s -o /dev/null -m 3 -w '%{http_code}' "http://$ip:80/")
if [ "$code" != 200 ]; then
  echo "Port 80 of the Service frontend returns HTTP $code, expected 200."
  exit 1
fi
echo "The Service frontend reaches $ready pods and returns HTTP 200."
