```bash
kubectl create serviceaccount {{sa}} -n {{ns}}
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
spec:
  serviceAccountName: {{sa}}
  containers:
  - name: {{pod}}
    image: nginx:1.29-alpine
```

```bash
kubectl apply -f {{pod}}.yaml
```

The kubelet mounts a short-lived token for `{{sa}}` into the Pod at `/var/run/secrets/kubernetes.io/serviceaccount/`. Requests the Pod sends to the API server with this token run as `system:serviceaccount:{{ns}}:{{sa}}`. The ServiceAccount of a Pod cannot change after it is created.
