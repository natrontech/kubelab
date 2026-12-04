```bash
kubectl describe limitrange -n test2
kubectl patch limitrange min-max-mem-policy -n test2 --type=json \
  -p '[{"op": "replace", "path": "/spec/limits/0/max/memory", "value": "500Mi"}]'
```

Then apply the pod:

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

A LimitRange is checked when a pod is created. The policy allowed at most `350Mi` per container, so the API server rejected the pod with `400Mi`. With the maximum raised to `500Mi`, the limit fits. The request defaults to the limit, which is above the minimum of `300Mi`.
