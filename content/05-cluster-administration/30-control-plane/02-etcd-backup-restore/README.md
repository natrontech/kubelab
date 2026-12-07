Back up etcd and restore it from a snapshot, as on a kubeadm control plane. A release went wrong today, and you roll the datastore back to yesterday. Read more in [Operating etcd clusters for Kubernetes](https://kubernetes.io/docs/tasks/administer-cluster/configure-upgrade-etcd/).

kubeadm runs etcd as a static pod and keeps its certificates in `/etc/kubernetes/pki/etcd`. Your k3s cluster stores its own state in SQLite, so the setup started a second etcd in the kubeadm layout. Its manifest is `/var/lib/rancher/k3s/agent/pod-manifests/etcd.yaml`. `etcdctl` and `etcdutl` are installed.

## Requirements

1. Save a snapshot of the running etcd to `/opt/etcd-backup/{{backup}}.db`, before you change anything.
2. Restore `/opt/etcd-backup/yesterday.db` into the new data directory `/var/lib/etcd-{{dir}}`.
3. Make the etcd static pod serve the restored data. Afterwards `/shop/release` holds `{{good}}` again.

Read a key with:

```bash
pki=/etc/kubernetes/pki/etcd
etcdctl --endpoints=https://127.0.0.1:2379 --cacert=$pki/ca.crt --cert=$pki/server.crt --key=$pki/server.key get /shop/release
```
