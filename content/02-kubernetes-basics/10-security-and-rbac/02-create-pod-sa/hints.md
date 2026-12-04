Create the ServiceAccount first. The Pod refers to it by name in the field `spec.serviceAccountName`.
---
`kubectl run` has no flag for the ServiceAccount. Generate a manifest with `kubectl run fly -n sky --image=nginx:1.29-alpine --dry-run=client -o yaml > fly.yaml` and add the field.
---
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
