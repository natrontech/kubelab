Capabilities are part of the container's `securityContext`. You can add and drop them one by one.
---
Generate a Pod manifest with `kubectl run clock -n time --image=nginx:1.29-alpine --dry-run=client -o yaml > clock.yaml`. Add `securityContext.capabilities.add` to the container. Capability names have no `CAP_` prefix there.
---
```yaml
spec:
  containers:
  - name: clock
    image: nginx:1.29-alpine
    securityContext:
      capabilities:
        add: ["SYS_TIME"]
```
