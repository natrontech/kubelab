# PV my-logs is a 1Gi hostPath volume for /var/log
pv=$(kubectl get pv my-logs -o json 2>/dev/null) || { echo "There is no PersistentVolume my-logs."; exit 1; }
size=$(jq -r '.spec.capacity.storage // "none"' <<<"$pv")
path=$(jq -r '.spec.hostPath.path // "none"' <<<"$pv")
if [ "$size" != 1Gi ]; then
  echo "PV my-logs has the capacity $size, expected 1Gi."
  exit 1
fi
if [ "$path" != /var/log ] && [ "$path" != /var/log/ ]; then
  echo "PV my-logs has the hostPath $path, expected /var/log."
  exit 1
fi
echo "PV my-logs is a 1Gi hostPath volume for /var/log."
