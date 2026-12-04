Limits belong to a container, under `resources.limits` in the pod spec. Write a manifest for this pod. `kubectl run` has no flags for limits.

---

Generate a draft with `kubectl run hungry-server --image=nginx:1.29-alpine -n app3 --dry-run=client -o yaml > pod.yaml`. Then add a `resources` block with `limits` for `memory` and `cpu` to the container.

---

The container part of the manifest:

```yaml
  containers:
    - name: hungry-server
      image: nginx:1.29-alpine
      resources:
        limits:
          memory: 500Mi
          cpu: 500m
```

Apply the file with `kubectl apply -f pod.yaml`.
