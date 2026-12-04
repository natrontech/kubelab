Start a throwaway Pod from the image and ask it who it is. The `id` command prints the UID of the current user.
---
```bash
kubectl run uid-test -n zoo --image=nginxinc/nginx-unprivileged:1.29-alpine --rm -it --restart=Never -- id
```

Then put the UID into `securityContext.runAsUser` of the Pod or of the container.
---
The image runs as UID `101`. The Pod spec:

```yaml
spec:
  securityContext:
    runAsUser: 101
  containers:
  - name: lion
    image: nginxinc/nginx-unprivileged:1.29-alpine
```
