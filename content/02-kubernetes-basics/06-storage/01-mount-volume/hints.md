Volumes are part of the pod spec: a `volumes` entry on the pod and a `volumeMounts` entry on the container. You cannot add them to a running pod, so you need to recreate it.

---

Export the pod with `kubectl get pod logger -n logs -o yaml > logger.yaml`. Add the volume and the mount, then recreate the pod with `kubectl replace --force -f logger.yaml`.

---

Add this to `logger.yaml`:

```yaml
spec:
  containers:
  - name: web
    # ...
    volumeMounts:
    - name: logger-volume
      mountPath: /data/access.log
  volumes:
  - name: logger-volume
    hostPath:
      path: /var/log/syslog
      type: File
```
