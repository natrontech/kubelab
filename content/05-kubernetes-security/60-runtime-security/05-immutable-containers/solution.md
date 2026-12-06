Edit the Deployment with `kubectl -n {{app}}-site edit deployment {{app}}`. Replace the security context and add two emptyDir volumes:

```yaml
    spec:
      containers:
      - name: nginx
        image: nginx:1.29-alpine
        securityContext:
          readOnlyRootFilesystem: true
          allowPrivilegeEscalation: false
        volumeMounts:
        - name: cache
          mountPath: /var/cache/nginx
        - name: run
          mountPath: /var/run
      volumes:
      - name: cache
        emptyDir: {}
      - name: run
        emptyDir: {}
```

Check the result in a new pod:

```bash
kubectl -n {{app}}-site rollout status deployment {{app}}
kubectl -n {{app}}-site exec deploy/{{app}} -- touch /test
kubectl -n {{app}}-site exec deploy/{{app}} -- touch /var/cache/nginx/test
```

The first `touch` fails with `Read-only file system`, the second works.

With `readOnlyRootFilesystem: true` alone, nginx does not start. Its log names one path at a time: first `mkdir() "/var/cache/nginx/client_temp" failed (30: Read-only file system)`, and once that path has a volume, `open() "/run/nginx.pid" failed`. In the Alpine image, `/var/run` is a link to `/run`, so either path works for the second volume. An emptyDir lives as long as the pod: what nginx writes there is gone after a restart, and the image itself never changes. The entrypoint also tries to add an IPv6 `listen` line to `/etc/nginx/conf.d/default.conf`. It cannot, says so in the log and starts anyway on IPv4.

`privileged: true` gives the container every capability and the devices of the node. A privileged process can remount the root filesystem read-write, so a read-only root filesystem means little without removing it. `allowPrivilegeEscalation: false` sets `no_new_privs`: no process in the container can gain more privileges than its parent, for example through a setuid binary. Kubernetes rejects `allowPrivilegeEscalation: false` together with `privileged: true`.

A root filesystem that nobody can write is what CKS calls immutable at runtime: to change the application, you build a new image and roll it out. A `hostPath` volume would undo that, because it writes to the node.
