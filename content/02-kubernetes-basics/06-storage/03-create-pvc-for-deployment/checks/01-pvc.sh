# PVC data is a bound 1Gi ReadWriteOnce claim from local-path
pvc=$(kubectl get pvc data -n storage-app -o json 2>/dev/null) || { echo "There is no PersistentVolumeClaim data in the namespace storage-app."; exit 1; }
size=$(jq -r '.spec.resources.requests.storage // "none"' <<<"$pvc")
class=$(jq -r '.spec.storageClassName // "none"' <<<"$pvc")
phase=$(jq -r '.status.phase' <<<"$pvc")
if [ "$size" != 1Gi ]; then
  echo "PVC data requests $size, expected 1Gi."
  exit 1
fi
if [ "$class" != local-path ]; then
  echo "PVC data uses the storage class $class, expected local-path."
  exit 1
fi
if ! jq -e '.spec.accessModes | index("ReadWriteOnce")' <<<"$pvc" >/dev/null; then
  echo "PVC data does not use the access mode ReadWriteOnce."
  exit 1
fi
if [ "$phase" != Bound ]; then
  echo "PVC data is $phase. local-path binds a claim once a pod uses it."
  exit 1
fi
echo "PVC data is bound."
