Save this manifest as `pv.yaml`:

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: my-logs
spec:
  capacity:
    storage: 1Gi
  volumeMode: Filesystem
  accessModes:
  - ReadWriteMany
  persistentVolumeReclaimPolicy: Retain
  hostPath:
    path: /var/log
```

```bash
kubectl apply -f pv.yaml
kubectl get pv my-logs
```

A PersistentVolume is a piece of storage that a PersistentVolumeClaim can bind to. `Retain` keeps the volume and its data when the claim is deleted, so an admin must clean it up by hand. `ReadWriteMany` allows pods on many nodes to mount it at the same time.
