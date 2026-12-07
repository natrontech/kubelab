```bash
kubectl -n tokens-{{app}} patch serviceaccount default -p '{"automountServiceAccountToken": false}'
```

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: {{app}}
  namespace: tokens-{{app}}
automountServiceAccountToken: false
```

```bash
kubectl -n tokens-{{app}} set serviceaccount deployment {{app}} {{app}}
kubectl -n tokens-{{app}} rollout status deployment {{app}}
kubectl -n tokens-{{app}} exec deploy/{{app}} -- ls /var/run/secrets/kubernetes.io/serviceaccount
```

The last command now fails with `No such file or directory`.

The ServiceAccount admission plugin adds a projected volume named `kube-api-access-<random>` to every new pod. It holds a short-lived token, the cluster's CA certificate and the namespace. `automountServiceAccountToken: false` stops that. On the ServiceAccount, it applies to every pod that runs as it. In the pod spec, it applies to that pod and overrides the ServiceAccount. The plugin acts only when a pod is created, so running pods keep their token until they are replaced. Changing the pod template of the Deployment starts that rollout.

A ServiceAccount of its own gives the app an identity that is not shared with every other pod in the namespace. If the app later needs the API, you grant that one ServiceAccount a Role and turn the token back on in its pod spec, without touching the `default` ServiceAccount. Turning automount off on `default` protects the pods that nobody gave a ServiceAccount.

A pod that does need a token is better off with a projected `serviceAccountToken` volume of its own, with a short `expirationSeconds` and an `audience` for the service that reads it.
