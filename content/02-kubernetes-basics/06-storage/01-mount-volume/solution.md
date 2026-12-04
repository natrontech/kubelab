Write the pod with the volume to `logger.yaml`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: logger
  namespace: logs
  labels:
    application: myapplication
spec:
  containers:
  - name: web
    image: nginx:1.29-alpine
    ports:
    - containerPort: 80
    volumeMounts:
    - name: logger-volume
      mountPath: /data/access.log
  volumes:
  - name: logger-volume
    hostPath:
      path: /var/log/syslog
      type: File
```

```bash
kubectl replace --force -f logger.yaml
kubectl exec logger -n logs -- tail /data/access.log
```

A `hostPath` volume mounts a file or directory of the node into the container. `type: File` makes the kubelet check that the path is an existing file. Volumes cannot be added to a running pod, so `kubectl replace --force` deletes the pod and creates it again.
