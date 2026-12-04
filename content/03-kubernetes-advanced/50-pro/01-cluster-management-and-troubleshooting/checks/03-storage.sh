# The PVC is bound to the 2Gi PV
ns=advanced-lab
size=$(kubectl get pv misconfigured-pv -o jsonpath='{.spec.capacity.storage}' 2>/dev/null)
[ -n "$size" ] || { echo "PersistentVolume misconfigured-pv is missing."; exit 1; }
[ "$size" = 2Gi ] || { echo "misconfigured-pv has a capacity of $size, not 2Gi."; exit 1; }
pvc=$(kubectl -n $ns get pvc misconfigured-pvc -o json 2>/dev/null) || { echo "PersistentVolumeClaim misconfigured-pvc is missing."; exit 1; }
[ "$(jq -r '.spec.storageClassName' <<<"$pvc")" = nfs-data ] || { echo "misconfigured-pvc does not use the storage class nfs-data."; exit 1; }
[ "$(jq -r '.status.phase' <<<"$pvc")" = Bound ] || { echo "misconfigured-pvc is not Bound yet."; exit 1; }
[ "$(jq -r '.spec.volumeName' <<<"$pvc")" = misconfigured-pv ] || { echo "misconfigured-pvc is bound to another volume, not misconfigured-pv."; exit 1; }
echo "misconfigured-pvc is bound to misconfigured-pv with 2Gi."
