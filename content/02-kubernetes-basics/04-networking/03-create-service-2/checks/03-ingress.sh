# The Ingress returns HTTP 200
code=$(curl -s -o /dev/null -m 3 -w '%{http_code}' -H 'Host: dev3.kubelab.local' http://127.0.0.1/)
if [ "$code" = 200 ]; then
  echo "http://dev3.kubelab.local/ returns HTTP 200."
  exit 0
fi
echo "http://dev3.kubelab.local/ returns HTTP $code, expected 200."
exit 1
