# Service webserver sends port 80 to the nginx pod
ip=$(kubectl get service webserver -n dev3 -o jsonpath='{.spec.clusterIP}' 2>/dev/null)
if [ -z "$ip" ]; then
  echo "There is no Service webserver in the namespace dev3."
  exit 1
fi
ready=$(kubectl get endpointslices -n dev3 -l kubernetes.io/service-name=webserver -o json \
  | jq '[.items[].endpoints[]? | select(.conditions.ready)] | length')
if [ "${ready:-0}" -lt 1 ]; then
  echo "Service webserver selects no ready pod. Compare its selector with the pod labels."
  exit 1
fi
code=$(curl -s -o /dev/null -m 3 -w '%{http_code}' "http://$ip:80/")
if [ "$code" != 200 ]; then
  echo "Port 80 of Service webserver does not answer with HTTP 200. Check port and targetPort."
  exit 1
fi
echo "Service webserver answers on port 80."
