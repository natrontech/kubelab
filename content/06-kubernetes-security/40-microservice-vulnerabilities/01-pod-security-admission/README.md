The namespace `psa-{{app}}` admits any pod, privileged or not. Enforce the `restricted` Pod Security Standard on it, and fix the Deployment `{{app}}` so that its pods are still admitted.

The [Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/) define three levels. `privileged` allows everything, `baseline` blocks known privilege escalations, and `restricted` also asks every pod to drop its privileges explicitly. [Pod Security Admission](https://kubernetes.io/docs/concepts/security/pod-security-admission/) applies a level to a namespace through a label.

- The namespace `psa-{{app}}` enforces the `restricted` level.
- The pods of `{{app}}` pass the `restricted` level, and all {{replicas}} of them are ready.
- The API server rejects a privileged pod in `psa-{{app}}`.

The image `nginxinc/nginx-unprivileged` runs as the user 101 and listens on port 8080, so the app needs no other change. To test whether the API server would admit a pod without creating it, add `--dry-run=server`:

```bash
kubectl run test -n psa-{{app}} --image=busybox:1.37 --privileged --dry-run=server
```
