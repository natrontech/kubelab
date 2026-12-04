There is no `kubectl create` shortcut for PersistentVolumes, so write a manifest. `kubectl explain persistentvolume.spec` lists the fields. A PersistentVolume belongs to the cluster, not to a namespace.

---

You need four fields under `spec`: `capacity.storage`, `accessModes`, `persistentVolumeReclaimPolicy` and `hostPath.path`.

---

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: my-logs
spec:
  capacity:
    storage: 1Gi
  accessModes:
  - ReadWriteMany
  persistentVolumeReclaimPolicy: Retain
  hostPath:
    path: /var/log
```

Save it as `pv.yaml` and run `kubectl apply -f pv.yaml`.
