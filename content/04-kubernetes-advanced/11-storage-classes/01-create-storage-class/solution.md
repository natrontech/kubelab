Save this manifest as `storage.yaml` and apply it with `kubectl apply -f storage.yaml`:

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: {{sc}}
provisioner: rancher.io/local-path
reclaimPolicy: Retain
volumeBindingMode: WaitForFirstConsumer
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: {{pvc}}
  namespace: {{ns}}
spec:
  storageClassName: {{sc}}
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: {{size}}Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
spec:
  containers:
    - name: busybox
      image: busybox:1.37
      command: ["sleep", "86400"]
      volumeMounts:
        - name: data
          mountPath: /data
  volumes:
    - name: data
      persistentVolumeClaim:
        claimName: {{pvc}}
```

Right after `kubectl apply`, the claim is `Pending`. `WaitForFirstConsumer` holds it back until the scheduler has picked a node for `{{pod}}`. Then the local-path provisioner creates a directory on that node and a PersistentVolume for it, and the claim binds. A local volume only works on its own node, so the volume must follow the pod, not the other way round.

`kubectl get pv` shows the new volume with the reclaim policy `Retain`. It comes from the class. When you delete the claim, the volume turns `Released` and keeps its data. An administrator then decides whether to delete it or bind it again.
