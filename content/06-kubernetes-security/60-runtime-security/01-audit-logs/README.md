The API server of this cluster keeps no record of who did what. Turn on audit logging, so the team of `audit-{{team}}` can see who reads Secrets and who changes their configuration.

An [audit policy](https://kubernetes.io/docs/tasks/debug/debug-cluster/audit/) sets a level for each kind of request: `None` logs nothing, `Metadata` logs who did what to which object, and `RequestResponse` also logs the object itself. A starting policy is in `/etc/kubernetes/audit/policy.yaml`.

- Reading or changing a Secret in any namespace is logged at level `Metadata`. The Secret's value never ends up in the log.
- Changes to ConfigMaps in the namespace `audit-{{team}}` are logged at level `RequestResponse`.
- Nothing else is logged.
- The API server writes the log to `/var/log/kubernetes/audit/audit.log`, keeps {{maxbackup}} old log files and deletes them after {{maxage}} days.

On this cluster, k3s runs the API server. Its flags go into `/etc/rancher/k3s/config.yaml` under `kube-apiserver-arg`, and `systemctl restart k3s` applies them. On a kubeadm cluster, like the one in the exam, the same flags go into `/etc/kubernetes/manifests/kube-apiserver.yaml`, together with volumes for the policy and the log directory.
