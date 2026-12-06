Find the binding, delete it, and grant the two permissions with a Role:

```bash
kubectl get clusterrolebindings -o wide | grep {{sa}}
kubectl delete clusterrolebinding {{crb}}
```

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: {{app}}-reader
  namespace: rbac-{{app}}
rules:
- apiGroups: [""]
  resources: ["pods"]
  verbs: ["get", "list", "watch"]
- apiGroups: [""]
  resources: ["configmaps"]
  resourceNames: ["{{cm}}"]
  verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: {{app}}-reader
  namespace: rbac-{{app}}
subjects:
- kind: ServiceAccount
  name: {{sa}}
  namespace: rbac-{{app}}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: {{app}}-reader
```

```bash
as=system:serviceaccount:rbac-{{app}}:{{sa}}
kubectl auth can-i --list -n rbac-{{app}} --as=$as
kubectl auth can-i get configmaps/{{cm}} -n rbac-{{app}} --as=$as      # yes
kubectl auth can-i get configmaps/legacy-settings -n rbac-{{app}} --as=$as   # no
kubectl auth can-i get secrets -n rbac-{{app}} --as=$as                # no
```

A ClusterRoleBinding grants its ClusterRole in every namespace and for cluster-scoped objects like Nodes. A RoleBinding grants a Role, or a ClusterRole, only inside its own namespace. That is why the fix has to delete the ClusterRoleBinding: a narrower Role next to it changes nothing, because RBAC only adds permissions and never takes them away.

`resourceNames` limits a rule to named objects. It works for `get`, `update` and `delete`, which name one object. A plain `list` or `watch` names no object, so a rule with `resourceNames` does not allow it. That is what you want here: listing all ConfigMaps would show `legacy-settings` too.

RBAC checks the user name, not the ServiceAccount object. The ServiceAccount `{{sa}}` in `rbac-{{app}}` authenticates as `system:serviceaccount:rbac-{{app}}:{{sa}}`, and `--as` impersonates exactly that name. `kubectl auth can-i --list` shows the rules that apply in one namespace. It is the quickest way to spot a leftover binding.
