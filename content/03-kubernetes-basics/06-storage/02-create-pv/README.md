Provide storage by hand and claim it. A [PersistentVolume](https://kubernetes.io/docs/concepts/storage/persistent-volumes/) (PV) is a piece of storage in the cluster. A PersistentVolumeClaim (PVC) in a namespace asks for storage, and Kubernetes binds it to a PV that fits. This cluster also has a default StorageClass that creates volumes on demand, so a claim only binds to your PV if it does not ask for that class.

- Create the PV `{{pv}}`: `{{size}}Gi`, access mode `ReadWriteOnce`, reclaim policy `Retain`, type `hostPath` with the path `/srv/{{pv}}`, and no StorageClass.
- Create the PVC `{{pvc}}` in `{{ns}}` that requests `{{size}}Gi` with `ReadWriteOnce`.
- `{{pvc}}` is bound to `{{pv}}`.
