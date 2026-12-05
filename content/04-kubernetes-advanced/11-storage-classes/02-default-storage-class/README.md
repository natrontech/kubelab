Make the StorageClass `{{sc}}` the default of the cluster instead of `local-path`, then prove it with a claim that names no class.

A PersistentVolumeClaim without `storageClassName` gets the default class when it is created. The default is the class with the annotation `storageclass.kubernetes.io/is-default-class: "true"`. If several classes carry it, new claims get the newest one, which surprises people, so keep exactly one. Read more in [Change the default StorageClass](https://kubernetes.io/docs/tasks/administer-cluster/change-default-storage-class/).

- `{{sc}}` is the default StorageClass, and no other class is.
- PersistentVolumeClaim: name `{{pvc}}` in the namespace `{{ns}}`, size `1Gi`, access mode `ReadWriteOnce`, no `storageClassName`. It may stay `Pending`: the class waits for a pod before it creates a volume.
