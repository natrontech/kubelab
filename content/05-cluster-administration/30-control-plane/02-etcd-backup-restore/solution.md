`etcdctl` talks to a running etcd over TLS. Take the endpoint and the certificate paths from the manifest, then save a snapshot:

```bash
pki=/etc/kubernetes/pki/etcd
etcdctl --endpoints=https://127.0.0.1:2379 --cacert=$pki/ca.crt --cert=$pki/server.crt --key=$pki/server.key \
  snapshot save /opt/etcd-backup/{{backup}}.db
etcdutl snapshot status /opt/etcd-backup/{{backup}}.db -w table
```

On a kubeadm node, `server.crt` also works as a client certificate. `healthcheck-client.crt` is the one kubeadm meant for this.

`etcdutl` works on files and needs no running etcd. A restore builds a fresh data directory from the snapshot. It refuses a directory that already exists, so it never overwrites the live data:

```bash
etcdutl snapshot restore /opt/etcd-backup/yesterday.db --data-dir /var/lib/etcd-{{dir}}
```

etcd still reads `/var/lib/etcd`. Point the data volume of the static pod at the new directory. The container keeps `--data-dir=/var/lib/etcd`, because only the host side of the mount changes:

```yaml
  volumes:
  - name: etcd-data
    hostPath:
      path: /var/lib/etcd-{{dir}}
      type: DirectoryOrCreate
```

The kubelet watches the manifest directory. When the file changes, it stops the old etcd and starts a new one. This takes up to a minute. Check the release:

```bash
etcdctl --endpoints=https://127.0.0.1:2379 --cacert=$pki/ca.crt --cert=$pki/server.crt --key=$pki/server.key get /shop/release --print-value-only
```

It prints `{{good}}`. `/shop/migrated-today` is gone, because it was written after yesterday's snapshot. On a real control plane the API server would now serve yesterday's objects. Restore only when you mean to lose everything written since the snapshot.
