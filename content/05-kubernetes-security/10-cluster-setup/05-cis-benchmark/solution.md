```bash
kube-bench run --benchmark k3s-cis-1.9 --targets master,node | grep FAIL
```

Besides 1.1.20 (file permissions of the k3s certificates) and 1.2.26, three checks fail:

| Check | Setting in the k3s config | Fix |
|---|---|---|
| 1.2.2 | `kube-apiserver-arg: token-auth-file=/etc/kubernetes/cis/tokens.csv` | remove it |
| 1.2.15 | `kube-apiserver-arg: profiling=true` | remove it |
| 4.2.4 | `kubelet-arg: read-only-port=10255` | remove it |

Delete the three entries from `/etc/rancher/k3s/config.yaml`, with an editor or with `yq`, then restart k3s:

```bash
yq -i 'del(."kube-apiserver-arg"[] | select(test("^(token-auth-file|profiling)="))) | del(."kubelet-arg"[] | select(test("^read-only-port=")))' /etc/rancher/k3s/config.yaml
systemctl restart k3s
kube-bench run --benchmark k3s-cis-1.9 --check 1.2.2,1.2.15,4.2.4
```

k3s starts the API server with `--profiling=false` and without a token file, and the kubelet with `--read-only-port=0`. Deleting the entries brings those defaults back.

- **1.2.2 static token file.** Each line of `/etc/kubernetes/cis/tokens.csv` is a bearer token with a user and groups. This one puts the user `break-glass` into `system:masters`, which RBAC cannot restrict: anyone with the token is cluster-admin. Static tokens never expire, and the API server reads the file only at startup, so you cannot even revoke one without a restart. Use client certificates, service account tokens or OIDC instead. After the fix the token gets 401 Unauthorized.
- **1.2.15 profiling.** `/debug/pprof` exposes the API server's memory and CPU profiles and lets a client keep it busy with long profiling runs. `kubectl get --raw /debug/pprof/` now answers `NotFound`.
- **4.2.4 read-only port.** Port 10255 serves the kubelet API without authentication or authorization: `curl http://127.0.0.1:10255/pods` listed every pod on the node, with its environment variables and volumes. The authenticated API on port 10250 stays.

kube-bench reads k3s's flags from the `Running kube-apiserver` and `Running kubelet` lines in `journalctl -u k3s`, which k3s writes at every start. That is why a check passes only after the restart.

On kubeadm, the same fixes are:

```yaml
# /etc/kubernetes/manifests/kube-apiserver.yaml, in the command of the container:
# delete --token-auth-file and its volume, and set
- --profiling=false
```

```yaml
# /var/lib/kubelet/config.yaml
readOnlyPort: 0
```

The kubelet restarts the API server on its own when the manifest changes. After a change to the kubelet's config, run `systemctl restart kubelet`.
