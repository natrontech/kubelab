Write the pod with the volume to `{{pod}}.yaml`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
  labels:
    application: myapplication
spec:
  containers:
  - name: web
    image: nginx:1.29-alpine
    ports:
    - containerPort: 80
    volumeMounts:
    - name: {{vol}}
      mountPath: /data/{{file}}
  volumes:
  - name: {{vol}}
    hostPath:
      path: /var/log/syslog
      type: File
```

```bash
kubectl replace --force -f {{pod}}.yaml
kubectl exec {{pod}} -n {{ns}} -- tail /data/{{file}}
```

A `hostPath` volume mounts a file or directory of the node into the container. `type: File` makes the kubelet check that the path is an existing file. Volumes cannot be added to a running pod, so `kubectl replace --force` deletes the pod and creates it again.
