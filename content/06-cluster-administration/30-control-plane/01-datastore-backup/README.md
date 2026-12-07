Before an upgrade you take a backup of the cluster's datastore. Back up the datastore of this cluster to `~/exercise/backup/{{name}}.db` while the cluster keeps running.

On a kubeadm cluster this is `etcdctl snapshot save`, a CKA classic. This k3s node stores its state in SQLite instead, served to the API server through [kine](https://github.com/k3s-io/kine), an etcd shim. The rules are the same: find the datastore, take a consistent copy while it is in use, and check that the copy holds your objects.

- The backup is a SQLite file at `~/exercise/backup/{{name}}.db`.
- It is complete and consistent, though k3s writes while you copy.
- It holds the ConfigMap `{{cm}}` from `{{ns}}`.
- Leave k3s running.
