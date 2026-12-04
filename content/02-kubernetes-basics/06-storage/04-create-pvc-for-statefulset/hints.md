`volumeClaimTemplates` sits in the StatefulSet spec, next to `template`. The StatefulSet creates one claim per pod from it, named `<template>-<pod>`, for example `data-webservice-0`.

---

Kubernetes does not allow changes to `volumeClaimTemplates` of an existing StatefulSet. Export the StatefulSet with `kubectl get statefulset webservice -n stateful-app -o yaml`, add the template and the `volumeMounts` entry, then delete the StatefulSet and apply your file.

---

```yaml
spec:
  template:
    spec:
      containers:
      - name: nginx
        # ...
        volumeMounts:
        - name: data
          mountPath: /data
  volumeClaimTemplates:
  - metadata:
      name: data
    spec:
      storageClassName: local-path
      accessModes: ["ReadWriteOnce"]
      resources:
        requests:
          storage: 1Gi
```
