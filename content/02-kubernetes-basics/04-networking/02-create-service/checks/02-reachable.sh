# Service hello forwards to both hello pods
ip=$(kubectl get service hello -n dev2 -o jsonpath='{.spec.clusterIP}' 2>/dev/null)
if [ -z "$ip" ]; then
  echo "There is no Service hello in the namespace dev2."
  exit 1
fi
ready=$(kubectl get endpointslices -n dev2 -l kubernetes.io/service-name=hello -o json \
  | jq '[.items[].endpoints[]? | select(.conditions.ready)] | length')
if [ "$ready" != 2 ]; then
  echo "Service hello selects $ready ready pods, expected the 2 hello pods."
  exit 1
fi
code=$(curl -s -o /dev/null -m 3 -w '%{http_code}' "http://$ip:8080/")
if [ "$code" != 200 ]; then
  echo "Port 8080 of Service hello does not answer with HTTP 200. Check port and targetPort."
  exit 1
fi
echo "Service hello reaches both pods on port 8080."
