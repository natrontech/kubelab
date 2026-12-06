```bash
kubectl label namespace psa-{{app}} pod-security.kubernetes.io/enforce=restricted
```

kubectl warns that the running pods of `{{app}}` violate the new level, and lists what is missing. Add it to the pod template with `kubectl -n psa-{{app}} edit deployment {{app}}`:

```yaml
    spec:
      securityContext:
        runAsNonRoot: true
        seccompProfile:
          type: RuntimeDefault
      containers:
      - name: {{app}}
        image: nginxinc/nginx-unprivileged:1.29-alpine
        securityContext:
          allowPrivilegeEscalation: false
          capabilities:
            drop: ["ALL"]
```

```bash
kubectl -n psa-{{app}} rollout status deployment {{app}}
kubectl run test -n psa-{{app}} --image=busybox:1.37 --privileged --dry-run=server
```

The last command fails with `violates PodSecurity "restricted:latest"`.

Pod Security Admission checks a pod only when it is created. Setting the label does not touch the pods that already run, so the app seems fine until a pod restarts or the Deployment rolls out. Then the ReplicaSet cannot create its pods, and `kubectl describe replicaset` shows the reason in a `FailedCreate` event. That is why the Deployment has to be fixed together with the label.

The four fields are what `restricted` asks for beyond `baseline`:

- `runAsNonRoot: true` makes the kubelet refuse to start a container whose user is root. The image sets the user 101, so the check passes.
- `allowPrivilegeEscalation: false` sets `no_new_privs`: a setuid binary cannot gain more rights than its parent process.
- `capabilities.drop: ["ALL"]` removes the Linux capabilities that containers get by default. Only `NET_BIND_SERVICE` may be added back.
- `seccompProfile.type: RuntimeDefault` filters system calls with the container runtime's default profile.

`runAsNonRoot` and `seccompProfile` work in the pod's `securityContext`, for all containers, or in each container's. The other two exist only per container.

Besides `enforce`, the label takes the modes `warn` (kubectl prints a warning) and `audit` (the audit log gets an annotation). Setting `warn=restricted` first is a safe way to find the workloads that would break. `pod-security.kubernetes.io/enforce-version` pins the level to the rules of one Kubernetes version. Without it, the rules of the running version apply.
