# PV my-logs is ReadWriteMany with reclaim policy Retain
pv=$(kubectl get pv my-logs -o json 2>/dev/null) || { echo "There is no PersistentVolume my-logs."; exit 1; }
if ! jq -e '.spec.accessModes | index("ReadWriteMany")' <<<"$pv" >/dev/null; then
  echo "PV my-logs has the access modes $(jq -c '.spec.accessModes' <<<"$pv"), expected ReadWriteMany."
  exit 1
fi
policy=$(jq -r '.spec.persistentVolumeReclaimPolicy' <<<"$pv")
if [ "$policy" != Retain ]; then
  echo "PV my-logs has the reclaim policy $policy, expected Retain."
  exit 1
fi
echo "PV my-logs is ReadWriteMany with reclaim policy Retain."
