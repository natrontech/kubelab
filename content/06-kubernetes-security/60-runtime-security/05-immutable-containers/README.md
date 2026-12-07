The nginx Deployment `{{app}}` in `{{app}}-site` runs privileged and can write anywhere in its containers. Make its containers immutable: an attacker who gets in must not be able to change the files of the image or drop new tools into it.

- Every container of `{{app}}` has a read-only root filesystem.
- nginx still answers HTTP on the Service `{{app}}`. Where nginx must write, give it an `emptyDir` volume, and nowhere else. No `hostPath`.
- No container runs privileged or allows privilege escalation.
- Both pods run the new spec and are ready.

The fields live in the container's [security context](https://kubernetes.io/docs/tasks/configure-pod-container/security-context/): `readOnlyRootFilesystem`, `privileged` and `allowPrivilegeEscalation`. `kubectl exec` into a pod and `touch /test` shows whether the root filesystem is writable.
