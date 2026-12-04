# The Database of Knowledge runs with its secrets, inscription and storage
ns=atlantis
d=$(kubectl -n $ns get deployment db-backend -o json 2>/dev/null) || { echo "Deployment db-backend is missing."; exit 1; }
c=$(jq '[.spec.template.spec.containers[] | select(.image | test("postgres"))][0] // .spec.template.spec.containers[0]' <<<"$d")
img=$(jq -r .image <<<"$c"); img=${img#docker.io/}; img=${img#library/}
[ "$img" = postgres:17-alpine ] || { echo "db-backend uses the image '$img', not postgres:17-alpine."; exit 1; }
ref() { jq -e --arg n "$1" --arg k "$2" '.env // [] | any(.name == $n and .valueFrom.secretKeyRef.name == "guardian-secret" and .valueFrom.secretKeyRef.key == $k)' <<<"$c" >/dev/null; }
ref POSTGRES_USER username || { echo "POSTGRES_USER does not come from the key username of guardian-secret."; exit 1; }
ref POSTGRES_PASSWORD password || { echo "POSTGRES_PASSWORD does not come from the key password of guardian-secret."; exit 1; }
jq -e '(.envFrom // [] | any(.configMapRef.name == "oracle-inscription")) or (.env // [] | any(.name == "POSTGRES_DB" and .valueFrom.configMapKeyRef.name == "oracle-inscription"))' <<<"$c" >/dev/null \
  || { echo "db-backend does not load the ConfigMap oracle-inscription as environment variables."; exit 1; }
jq -e --argjson c "$c" '[.spec.template.spec.volumes[]? | select(.persistentVolumeClaim.claimName == "database-artifact") | .name] as $v
  | $c.volumeMounts // [] | any((.name as $n | $v | index($n)) and (.mountPath | rtrimstr("/")) == "/var/lib/postgresql/data")' <<<"$d" >/dev/null \
  || { echo "db-backend does not mount the PVC database-artifact at /var/lib/postgresql/data."; exit 1; }
[ "$(jq -r '.status.readyReplicas // 0' <<<"$d")" -ge 1 ] || { echo "db-backend has no ready pod yet. Check its pods and logs."; exit 1; }
kubectl -n $ns get service db-backend -o json 2>/dev/null | jq -e 'any(.spec.ports[]; .port == 5432)' >/dev/null || { echo "Service db-backend with port 5432 is missing."; exit 1; }
ready=$(kubectl -n $ns get endpointslices -l kubernetes.io/service-name=db-backend -o json | jq '[.items[].endpoints[]? | select(.conditions.ready)] | length')
[ "$ready" -ge 1 ] || { echo "Service db-backend does not route to any ready pod. Check its selector."; exit 1; }
echo "db-backend is running with its secrets, inscription and storage."
