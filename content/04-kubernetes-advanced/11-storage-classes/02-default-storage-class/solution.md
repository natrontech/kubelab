```bash
kubectl annotate storageclass local-path storageclass.kubernetes.io/is-default-class=false --overwrite
kubectl annotate storageclass {{sc}} storageclass.kubernetes.io/is-default-class=true --overwrite
kubectl get storageclass
```

Then create the claim without a class:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: {{pvc}}
  namespace: {{ns}}
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
```

`kubectl get storageclass` now shows `(default)` next to `{{sc}}` only. The DefaultStorageClass admission plugin fills in `storageClassName` when a claim arrives without one, so `kubectl get pvc {{pvc}} -n {{ns}}` shows the class `{{sc}}`. The claim stays `Pending` until a pod uses it, because the class binds with `WaitForFirstConsumer`.

The annotation only counts when its value is exactly `"true"`, so `"false"` and removing it both work. `kubectl patch storageclass local-path -p '{"metadata":{"annotations":{"storageclass.kubernetes.io/is-default-class":"false"}}}'` does the same as `kubectl annotate`.

Order matters for claims: the class is set once, at creation. A claim created while `local-path` was still the default keeps `local-path` until you delete and recreate it.
