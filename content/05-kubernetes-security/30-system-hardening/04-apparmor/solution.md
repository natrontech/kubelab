Load the profile into the kernel and check its mode:

```bash
apparmor_parser -r /etc/apparmor.d/k8s-{{app}}-readonly
aa-status | grep k8s-{{app}}-readonly
```

`-r` loads the profile, or replaces it if it is already loaded. Without flags in the profile, it runs in enforce mode: AppArmor blocks what the profile denies. In complain mode (`apparmor_parser -C`, or `flags=(complain)`) it would only log.

The security context of a running pod cannot change, so create the pod again with the field:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: {{app}}
  namespace: apparmor-{{app}}
spec:
  containers:
  - name: {{app}}
    image: busybox:1.37
    command: [sh, -c, 'echo "serving {{app}} read-only"; sleep 1d']
    securityContext:
      appArmorProfile:
        type: Localhost
        localhostProfile: k8s-{{app}}-readonly
```

```bash
kubectl replace --force -f {{app}}.yaml
kubectl -n apparmor-{{app}} exec {{app}} -- cat /proc/1/attr/current
kubectl -n apparmor-{{app}} exec {{app}} -- touch /tmp/test
```

The first command prints `k8s-{{app}}-readonly (enforce)`, and `touch` fails with `Permission denied`.

`type: Localhost` names a profile that is already loaded on the node. The other types are `RuntimeDefault`, the container runtime's own profile and the usual default, and `Unconfined`. The field also works in the pod's `securityContext`, where it applies to every container that sets none of its own. Since Kubernetes 1.30 this field replaces the annotation `container.apparmor.security.beta.kubernetes.io/<container>`, which is deprecated.

In the profile, `file,` allows every file access, and `deny /** w,` takes writes away again. A `deny` rule always wins over an allow rule, so the container cannot write `/dev/null` either: `2>/dev/null` inside the pod fails with `Permission denied`. `#include <abstractions/base>` adds what nearly every program needs, such as shared libraries and signals from the container runtime.

If the profile is missing on the node, the container does not start and `kubectl describe pod` shows an error that names the profile. `apparmor.service` loads every profile in `/etc/apparmor.d/` at boot, so a profile there survives a reboot of the node.
