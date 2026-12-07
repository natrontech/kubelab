Turn on encryption at rest for Secrets, and make sure the Secrets that already exist in `secrets-{{team}}` get encrypted too. Today this cluster stores Secrets in plain text: anyone who can read the datastore, or a backup of it, can read every password.

This cluster keeps its data in SQLite instead of etcd. The following prints the Secret `{{secret}}` as it is stored, and its password is right there:

```bash
sqlite3 'file:/var/lib/rancher/k3s/server/db/state.db?mode=ro' \
  "select value from kine where name='/registry/secrets/secrets-{{team}}/{{secret}}' order by id desc limit 1" | cat -v
```

On a kubeadm cluster, `etcdctl get /registry/secrets/secrets-{{team}}/{{secret}}` with the client certificates from `/etc/kubernetes/pki/etcd/` shows the same value from etcd.

The API server encrypts data with the providers of an [EncryptionConfiguration](https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/). The first provider in the list encrypts every write, and every provider in the list can decrypt. An encrypted value starts with `k8s:enc:` followed by the provider's name.

- Put the EncryptionConfiguration in `/etc/kubernetes/enc/`.
- The API server encrypts every new Secret with `aescbc`, `aesgcm` or `secretbox`.
- Every Secret in `secrets-{{team}}` is stored encrypted.
- The API server can still read every Secret in the cluster, and `{{secret}}` keeps its password.

On this cluster, k3s runs the API server. Its flags go into `/etc/rancher/k3s/config.yaml` under `kube-apiserver-arg`, without the leading dashes, and `systemctl restart k3s` applies them. If k3s does not come back, `journalctl -u k3s -n 50` shows why. On a kubeadm cluster, like the one in the exam, the flag goes into `/etc/kubernetes/manifests/kube-apiserver.yaml`, together with a `hostPath` volume for `/etc/kubernetes/enc`.

Keep the key file. The API server cannot read a Secret without the key that encrypted it.
