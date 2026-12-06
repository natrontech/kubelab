Install the profile where the kubelet looks for it:

```bash
mkdir -p /var/lib/kubelet/seccomp/profiles
cp /root/seccomp/{{profile}}.json /var/lib/kubelet/seccomp/profiles/
```

Set `RuntimeDefault` for the whole pod, and the stricter profile for `app`:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{app}}
  namespace: seccomp-{{app}}
spec:
  securityContext:
    seccompProfile:
      type: RuntimeDefault
  containers:
  - name: app
    image: busybox:1.37
    command: [sleep, 1d]
    securityContext:
      seccompProfile:
        type: Localhost
        localhostProfile: profiles/{{profile}}.json
  - name: log-shipper
    image: busybox:1.37
    command: [sleep, 1d]
```

```bash
kubectl apply -f /root/seccomp/{{app}}.yaml
kubectl -n seccomp-{{app}} exec {{app}} -c app -- grep Seccomp /proc/1/status
kubectl -n seccomp-{{app}} exec {{app}} -c app -- sh -c 'touch /tmp/x && chmod 600 /tmp/x'
kubectl -n seccomp-{{app}} exec {{app}} -c log-shipper -- sh -c 'touch /tmp/x && chmod 600 /tmp/x'
```

Both containers show `Seccomp: 2`. In `app`, `touch` works and `chmod` fails with `Operation not permitted`. In `log-shipper` both work.

A container's `seccompProfile` wins over the pod's, so `app` gets the profile from the file and `log-shipper` falls back to the pod's `RuntimeDefault`. `localhostProfile` is a path relative to `/var/lib/kubelet/seccomp/`. If the file is missing, the container does not start, and `kubectl describe pod` shows an error that names the path. A running pod's security context cannot change, so a pod that already ran without a profile has to be deleted and created again.

In `/proc/<pid>/status`, `Seccomp: 0` means no filter, `1` is strict mode, which almost no program uses, and `2` means a filter is active. `RuntimeDefault` is the container runtime's own filter: a list of the few hundred calls that ordinary programs need. Calls such as `mount`, `reboot` or loading a kernel module stay blocked unless the container has the matching capability.

The profile in this task allows every system call by default (`SCMP_ACT_ALLOW`) and makes the `chmod` family fail with an error (`SCMP_ACT_ERRNO`, which returns `EPERM`). It names four calls because programs and CPU architectures use different ones: arm64 has no `chmod` call at all, only `fchmodat`. A strict profile works the other way round: `SCMP_ACT_ERRNO` by default and a list of the calls the program needs.

To give every pod on a node `RuntimeDefault` without asking for it, start the kubelet with `--seccomp-default`. On k3s that is `seccomp-default=true` under `kubelet-arg` in `/etc/rancher/k3s/config.yaml`. On kubeadm it is `seccompDefault: true` in `/var/lib/kubelet/config.yaml`.
