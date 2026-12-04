A ConfigMap becomes files through two parts of the Pod spec: a volume of type `configMap` under `spec.volumes`, and a `volumeMounts` entry in the container that points to that volume.
---
Generate a Pod manifest and add the two parts:

```bash
kubectl run simple-pod -n pink --image=nginx:1.29-alpine --dry-run=client -o yaml > pod.yaml
```
---
```yaml
spec:
  containers:
  - name: simple-pod
    image: nginx:1.29-alpine
    volumeMounts:
    - name: config
      mountPath: /data
  volumes:
  - name: config
    configMap:
      name: web-server-data
```

Check the result with `kubectl exec simple-pod -n pink -- ls /data`.
