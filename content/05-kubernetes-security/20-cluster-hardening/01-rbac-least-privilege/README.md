The app `{{app}}` in the namespace `rbac-{{app}}` runs as the ServiceAccount `{{sa}}`, and that ServiceAccount is a cluster admin. Cut its permissions down to what the app needs: reading its Pods and one ConfigMap.

Somebody bound `{{sa}}` to the ClusterRole `cluster-admin` to get the app working. Every pod of the app holds a token for that ServiceAccount. Whoever gets into one of those pods can read every Secret and change anything in the cluster. The [RBAC good practices](https://kubernetes.io/docs/concepts/security/rbac-good-practices/) call for least privilege: each subject gets only the verbs and objects it needs, in the namespaces where it needs them.

- `{{sa}}` can `get`, `list` and `watch` Pods in `rbac-{{app}}`.
- `{{sa}}` can `get` the ConfigMap `{{cm}}` in `rbac-{{app}}`, and no other ConfigMap.
- `{{sa}}` can do nothing else: no Secrets, no changes, nothing in other namespaces or cluster-wide.
- No ClusterRoleBinding names `{{sa}}`. Grant the permissions with a Role and a RoleBinding in `rbac-{{app}}`.
- The Deployment `{{app}}` keeps running as `{{sa}}`.

`kubectl auth can-i` with `--as=system:serviceaccount:rbac-{{app}}:{{sa}}` asks the API server what the ServiceAccount may do. The [RBAC reference](https://kubernetes.io/docs/reference/access-authn-authz/rbac/) has the format of Roles and RoleBindings.
