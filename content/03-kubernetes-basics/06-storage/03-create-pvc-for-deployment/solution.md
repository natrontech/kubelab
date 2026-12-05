Save this manifest as `storage.yaml` and apply it with `kubectl apply -f storage.yaml`:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: {{pvc}}
  namespace: {{ns}}
spec:
  storageClassName: local-path
  accessModes:
  - ReadWriteOnce
  resources:
    requests:
      storage: {{size}}Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: storage-pod
  namespace: {{ns}}
spec:
  containers:
  - name: busybox
    image: busybox:1.37
    command: ["sleep", "86400"]
    volumeMounts:
    - name: {{pvc}}
      mountPath: /data
  volumes:
  - name: {{pvc}}
    persistentVolumeClaim:
      claimName: {{pvc}}
```

The claim asks the storage class `local-path` for a volume. Its binding mode is `WaitForFirstConsumer`, so the provisioner creates the PersistentVolume only when the pod is scheduled, on the same node. Then the claim becomes `Bound` and the kubelet mounts the volume at `/data`.
