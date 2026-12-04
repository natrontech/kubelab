# StatefulSet webservice has the volume claim template data
sts=$(kubectl get statefulset webservice -n stateful-app -o json 2>/dev/null) || { echo "The StatefulSet webservice is missing from the namespace stateful-app."; exit 1; }
t=$(jq -c 'first(.spec.volumeClaimTemplates[]? | select(.metadata.name == "data")) // empty' <<<"$sts")
if [ -z "$t" ]; then
  echo "The StatefulSet webservice has no volume claim template named data."
  exit 1
fi
size=$(jq -r '.spec.resources.requests.storage // "none"' <<<"$t")
class=$(jq -r '.spec.storageClassName // "local-path"' <<<"$t")
if [ "$size" != 1Gi ]; then
  echo "The template data requests $size, expected 1Gi."
  exit 1
fi
if [ "$class" != local-path ]; then
  echo "The template data uses the storage class $class, expected local-path."
  exit 1
fi
if ! jq -e '.spec.accessModes | index("ReadWriteOnce")' <<<"$t" >/dev/null; then
  echo "The template data does not use the access mode ReadWriteOnce."
  exit 1
fi
if ! jq -e 'any(.spec.template.spec.containers[] | select(.name == "nginx") | .volumeMounts[]?; .name == "data" and (.mountPath == "/data" or .mountPath == "/data/"))' <<<"$sts" >/dev/null; then
  echo "The container nginx does not mount data at /data."
  exit 1
fi
echo "The StatefulSet webservice has the volume claim template data, mounted at /data."
