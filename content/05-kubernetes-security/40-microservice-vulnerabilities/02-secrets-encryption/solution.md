Write the configuration with a fresh key:

```bash
mkdir -p /etc/kubernetes/enc
key=$(head -c 32 /dev/urandom | base64)
cat > /etc/kubernetes/enc/enc.yaml <<EOF
apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources: [secrets]
  providers:
  - aescbc:
      keys:
      - name: key1
        secret: $key
  - identity: {}
EOF
chmod 600 /etc/kubernetes/enc/enc.yaml
```

Point the API server at it and restart k3s:

```yaml
kube-apiserver-arg:
- encryption-provider-config=/etc/kubernetes/enc/enc.yaml
```

```bash
systemctl restart k3s
kubectl get secrets -n secrets-{{team}} -o json | kubectl replace -f -
sqlite3 'file:/var/lib/rancher/k3s/server/db/state.db?mode=ro' \
  "select substr(value, 1, 30) from kine where name='/registry/secrets/secrets-{{team}}/{{secret}}' order by id desc limit 1"
```

The datastore now holds `k8s:enc:aescbc:v1:key1:` followed by random bytes, and `kubectl get secret {{secret}} -n secrets-{{team}} -o yaml` still shows the value.

The API server runs every write of a Secret through the first provider in the list, and tags the stored value with the provider and key name. On a read, it picks the provider by that tag. `identity` has no tag and matches anything that is not encrypted, so with `identity` last, the API server reads old plain-text Secrets and new encrypted ones side by side. Without `identity` in the list, every Secret written before the change becomes unreadable.

Nothing re-encrypts what is already stored. `kubectl replace` sends each Secret back unchanged. The API server sees that the stored value was read with a provider other than the first, writes it again, and the write goes through `aescbc`. `-A` instead of `-n` does the same for the whole cluster.

The providers differ in strength. `secretbox` (XSalsa20 and Poly1305) is the strongest of the three local ones. `aesgcm` needs a new key at least every 200,000 writes. The Kubernetes docs no longer recommend `aescbc` because CBC is open to padding oracle attacks, but exam tasks still use it. All three keep the key next to the data on the control plane node, so they protect a stolen datastore or backup, not a stolen node. A `kms` provider keeps the key in an external key management service.

To change the key later, add the new key above the old one in the same provider, restart, replace all Secrets, and only then remove the old key. To turn encryption off, put `identity` first, restart and replace again.

On kubeadm, the flag is `--encryption-provider-config` in `/etc/kubernetes/manifests/kube-apiserver.yaml`. The API server runs in a container there, so the manifest also needs a `hostPath` volume and a `volumeMount` for `/etc/kubernetes/enc`. etcd shows the stored value with `etcdctl get /registry/secrets/<namespace>/<name>` and the client certificates from `/etc/kubernetes/pki/etcd/`.
