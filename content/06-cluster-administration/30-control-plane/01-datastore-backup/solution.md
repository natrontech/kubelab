```bash
ls -l /var/lib/rancher/k3s/server/db/
sqlite3 /var/lib/rancher/k3s/server/db/state.db ".backup /root/exercise/backup/{{name}}.db"
sqlite3 -readonly ~/exercise/backup/{{name}}.db "PRAGMA integrity_check"
sqlite3 -readonly ~/exercise/backup/{{name}}.db \
  "SELECT name FROM kine WHERE name LIKE '/registry/configmaps/{{ns}}/%'"
```

The API server stores each object under a key like `/registry/<resource>/<namespace>/<name>`. In etcd these are keys. kine maps them to rows of the table `kine`, one row per revision.

SQLite in WAL mode writes changes to `state.db-wal` first and moves them into `state.db` later. A plain `cp state.db` can miss recent writes or catch a page half written. `.backup` uses SQLite's online backup API: it reads a consistent snapshot while k3s keeps writing.

On kubeadm, the same job looks like this. The certificates come from the etcd static pod manifest:

```bash
ETCDCTL_API=3 etcdctl --endpoints=https://127.0.0.1:2379 \
  --cacert=/etc/kubernetes/pki/etcd/ca.crt \
  --cert=/etc/kubernetes/pki/etcd/server.crt \
  --key=/etc/kubernetes/pki/etcd/server.key \
  snapshot save /opt/backup/etcd.db
etcdutl snapshot status /opt/backup/etcd.db
```

To restore on kubeadm, run `etcdutl snapshot restore` into a new data directory, then point the `hostPath` of the etcd static pod at it. The kubelet restarts etcd with the old state. On k3s you stop k3s, put the backup in place of `state.db`, remove `state.db-wal` and `state.db-shm`, and start k3s again. k3s clusters with embedded etcd have `k3s etcd-snapshot save` for both.

Do not restore in this lab: the cluster would forget the work of your other exercises.
