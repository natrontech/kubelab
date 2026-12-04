```bash
kubectl create serviceaccount bird -n sky
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: fly
  namespace: sky
spec:
  serviceAccountName: bird
  containers:
  - name: fly
    image: nginx:1.29-alpine
```

```bash
kubectl apply -f fly.yaml
```

The kubelet mounts a short-lived token for `bird` into the Pod at `/var/run/secrets/kubernetes.io/serviceaccount/`. Requests the Pod sends to the API server with this token run as `system:serviceaccount:sky:bird`. The ServiceAccount of a Pod cannot change after it is created.
