Create a StorageClass whose volumes outlive their claims, then use it for a claim and a pod.

A StorageClass names the provisioner that creates volumes. Its `reclaimPolicy` decides what happens to a volume when its claim is deleted: `Delete` removes it, `Retain` keeps it and its data. Its `volumeBindingMode` decides when the volume is created: `Immediate` at once, `WaitForFirstConsumer` only when a pod that uses the claim is scheduled. Read more in [Storage Classes](https://kubernetes.io/docs/concepts/storage/storage-classes/).

- StorageClass: name `{{sc}}`, provisioner `rancher.io/local-path` (the one k3s ships), reclaim policy `Retain`, binding mode `WaitForFirstConsumer`
- PersistentVolumeClaim: name `{{pvc}}` in the namespace `{{ns}}`, class `{{sc}}`, size `{{size}}Gi`, access mode `ReadWriteOnce`
- Pod: name `{{pod}}` in `{{ns}}`, image `busybox:1.37`, mounts the claim at `/data` and keeps running
- At the end, the claim is `Bound`.
