Request storage with a [PersistentVolumeClaim](https://kubernetes.io/docs/concepts/storage/persistent-volumes/#persistentvolumeclaims) and mount it into a pod.

- Namespace: `{{ns}}` (it already exists)
- PersistentVolumeClaim: name `{{pvc}}`, storage class `local-path`, size `{{size}}Gi`, access mode `ReadWriteOnce`
- Pod: name `storage-pod`, image `busybox:1.37`, mounts the claim at `/data`
- The pod keeps running, and the claim is `Bound`.
