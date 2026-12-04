# The Web Relic runs and knows how to reach the database
ns=atlantis
d=$(kubectl -n $ns get deployment web-app -o json 2>/dev/null) || { echo "Deployment web-app is missing."; exit 1; }
c=$(jq '[.spec.template.spec.containers[] | select(.image | test("nginx"))][0] // .spec.template.spec.containers[0]' <<<"$d")
img=$(jq -r .image <<<"$c"); img=${img#docker.io/}; img=${img#library/}
[ "$img" = nginx:1.29-alpine ] || { echo "web-app uses the image '$img', not nginx:1.29-alpine."; exit 1; }
host=$(jq -r '.env // [] | map(select(.name == "DB_HOST"))[0].value // ""' <<<"$c")
case "$host" in
  db-backend|db-backend.atlantis|db-backend.atlantis.svc|db-backend.atlantis.svc.cluster.local) ;;
  *) echo "DB_HOST of web-app is '$host', not db-backend."; exit 1 ;;
esac
ref() { jq -e --arg n "$1" --arg k "$2" '.env // [] | any(.name == $n and .valueFrom.secretKeyRef.name == "guardian-secret" and .valueFrom.secretKeyRef.key == $k)' <<<"$c" >/dev/null; }
ref DB_USERNAME username || { echo "DB_USERNAME does not come from the key username of guardian-secret."; exit 1; }
ref DB_PASSWORD password || { echo "DB_PASSWORD does not come from the key password of guardian-secret."; exit 1; }
[ "$(jq -r '.status.readyReplicas // 0' <<<"$d")" -ge 1 ] || { echo "web-app has no ready pod yet."; exit 1; }
kubectl -n $ns get service web-service -o json 2>/dev/null | jq -e 'any(.spec.ports[]; .port == 80)' >/dev/null || { echo "Service web-service with port 80 is missing."; exit 1; }
ready=$(kubectl -n $ns get endpointslices -l kubernetes.io/service-name=web-service -o json | jq '[.items[].endpoints[]? | select(.conditions.ready)] | length')
[ "$ready" -ge 1 ] || { echo "Service web-service does not route to any ready pod. Check its selector."; exit 1; }
echo "web-app is running and knows the way to db-backend."
