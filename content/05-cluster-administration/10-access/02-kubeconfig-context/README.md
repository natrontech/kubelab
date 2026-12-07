The user `{{user}}` has a signed certificate and may edit objects in `{{ns}}`. Build a kubeconfig file so `{{user}}` can work there without extra flags.

A [kubeconfig](https://kubernetes.io/docs/concepts/configuration/organize-cluster-access-kubeconfig/) holds three lists. Clusters say where the API server is and which CA to trust. Users hold credentials. Contexts join a cluster, a user and an optional default namespace under one name. `current-context` picks the context kubectl uses.

In `~/exercise/kubeconfig` you find `{{user}}.crt`, `{{user}}.key` and the cluster CA `ca.crt`. The API server listens on `https://127.0.0.1:6443`.

- Write the kubeconfig to `~/exercise/kubeconfig/{{user}}.kubeconfig`.
- It has a context `{{context}}` with the user `{{user}}` and the default namespace `{{ns}}`.
- `{{context}}` is the current context.
- Leave `/etc/rancher/k3s/k3s.yaml`, the admin kubeconfig, as it is.
