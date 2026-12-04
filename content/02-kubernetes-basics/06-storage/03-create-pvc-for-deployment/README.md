Request storage with a PersistentVolumeClaim and mount it into a pod.

- Namespace: `storage-app` (it already exists)
- PersistentVolumeClaim: name `data`, storage class `local-path`, size `1Gi`, access mode `ReadWriteOnce`
- Pod: name `storage-pod`, image `busybox:1.37`, mounts the claim at `/data`
- The pod keeps running, and the claim is `Bound`.
