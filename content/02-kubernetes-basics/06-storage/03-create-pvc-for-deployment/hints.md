Write one manifest with two objects: a PersistentVolumeClaim and a pod. `kubectl get storageclass` lists the available storage classes. The busybox image exits at once, so give the container a command that keeps it running, for example `["sleep", "86400"]`.

---

The pod needs a `volumes` entry with `persistentVolumeClaim.claimName: data`, and the container needs a `volumeMounts` entry for `/data`. The claim stays `Pending` until a pod uses it, because `local-path` waits for the first consumer.

---

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: data
  namespace: storage-app
spec:
  storageClassName: local-path
  accessModes:
  - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
---
apiVersion: v1
kind: Pod
metadata:
  name: storage-pod
  namespace: storage-app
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
      claimName: data
```
