```yaml
apiVersion: v1
kind: Pod
metadata:
  name: clock
  namespace: time
spec:
  containers:
  - name: clock
    image: nginx:1.29-alpine
    securityContext:
      capabilities:
        add: ["SYS_TIME"]
```

```bash
kubectl apply -f clock.yaml
kubectl exec clock -n time -- grep Cap /proc/1/status
```

Linux splits the power of root into capabilities. The container runtime grants a small default set, and `capabilities.add` adds one more to it. `CAP_SYS_TIME` allows a process to set the system clock. This is safer than `privileged: true`, which grants every capability.
