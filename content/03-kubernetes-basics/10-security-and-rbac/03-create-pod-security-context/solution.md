Find the UID of the image user:

```bash
kubectl run uid-test -n {{ns}} --image=nginxinc/nginx-unprivileged:1.29-alpine --rm -it --restart=Never -- id
# uid=101(nginx) gid=101(nginx) groups=101(nginx)
```

Create the Pod:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{pod}}
  namespace: {{ns}}
spec:
  securityContext:
    runAsUser: 101
  containers:
  - name: {{pod}}
    image: nginxinc/nginx-unprivileged:1.29-alpine
```

`runAsUser` makes the container runtime start the process with UID 101, whatever the image says. This image listens on port 8080 instead of 80, so it does not need root to bind its port. A Pod-level `securityContext` applies to all containers. A container-level one overrides it for that container.
