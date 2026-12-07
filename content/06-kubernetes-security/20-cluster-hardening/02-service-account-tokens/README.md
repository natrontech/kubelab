The pods of `{{app}}` in the namespace `tokens-{{app}}` run as the `default` ServiceAccount and carry its token, but the app never talks to the API server. Take the token away from them, and from every pod that starts in this namespace later.

Unless told otherwise, Kubernetes mounts a token for the pod's ServiceAccount into every container, at `/var/run/secrets/kubernetes.io/serviceaccount/token`. Whoever gets into the container can send that token to the API server and act as the ServiceAccount. An app that does not need the API should not have one. [Opt out of API credential automounting](https://kubernetes.io/docs/tasks/configure-pod-container/configure-service-account/#opt-out-of-api-credential-automounting) shows the field that controls it.

- The `default` ServiceAccount in `tokens-{{app}}` no longer mounts its token into pods.
- The Deployment `{{app}}` runs as its own ServiceAccount, `{{app}}`.
- No pod of `{{app}}` has a ServiceAccount token.
- All {{replicas}} pods of `{{app}}` are ready.
