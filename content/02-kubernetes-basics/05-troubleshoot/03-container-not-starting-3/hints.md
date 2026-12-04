Write a pod manifest with a `400Mi` memory limit and apply it. Read the error message. Then list the policies of the namespace with `kubectl get limitrange -n test2`.

---

The LimitRange `min-max-mem-policy` allows at most `350Mi` of memory per container. Raise the maximum to at least `400Mi` with `kubectl edit limitrange` or `kubectl patch`, then create the pod.

---

```bash
kubectl patch limitrange min-max-mem-policy -n test2 --type=json \
  -p '[{"op": "replace", "path": "/spec/limits/0/max/memory", "value": "500Mi"}]'
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: mapper
  namespace: test2
spec:
  containers:
  - name: mapper
    image: nginx:1.29-alpine
    resources:
      limits:
        memory: 400Mi
```
