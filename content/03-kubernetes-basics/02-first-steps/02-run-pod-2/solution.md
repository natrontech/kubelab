Save this as `pod.yaml`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
spec:
  containers:
    - name: redis
      image: redis:8.2-alpine
```

```bash
kubectl apply -f pod.yaml
kubectl get pods -n {{ns}}
```

`kubectl apply` sends the object in the file to the API server and creates it, or updates it if it exists. The namespace in `metadata` means you do not need `-n` on the command line. `kubectl run ... --dry-run=client -o yaml` is a quick way to get a correct draft.
