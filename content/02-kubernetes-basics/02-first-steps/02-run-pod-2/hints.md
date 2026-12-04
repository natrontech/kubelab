A pod manifest has four top-level fields: `apiVersion`, `kind`, `metadata` and `spec`. Write it to a file, for example `pod.yaml`, and apply it with `kubectl apply -f`.

---

Let kubectl write a first draft for you: `kubectl run simple-pod --image=redis:8.2-alpine -n app2 --dry-run=client -o yaml > pod.yaml`. Look at the file, then apply it.

---

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: simple-pod
  namespace: app2
spec:
  containers:
    - name: redis
      image: redis:8.2-alpine
```

Save this as `pod.yaml` and run `kubectl apply -f pod.yaml`.
