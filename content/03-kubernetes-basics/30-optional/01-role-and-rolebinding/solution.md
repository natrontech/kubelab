```bash
kubectl create serviceaccount {{sa}} -n {{ns}}
kubectl create role {{role}} -n {{ns}} --verb=get,list,create,update,delete --resource=pods
kubectl create rolebinding {{role}}-binding -n {{ns}} --role={{role}} --serviceaccount={{ns}}:{{sa}}
kubectl auth can-i get pods -n {{ns}} --as=system:serviceaccount:{{ns}}:{{sa}}
```

The same objects as YAML:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: {{sa}}
  namespace: {{ns}}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: {{role}}
  namespace: {{ns}}
rules:
- apiGroups: [""]
  resources: ["pods"]
  verbs: ["get", "list", "create", "update", "delete"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: {{role}}-binding
  namespace: {{ns}}
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: {{role}}
subjects:
- kind: ServiceAccount
  name: {{sa}}
  namespace: {{ns}}
```

A Role only describes permissions and grants nothing by itself. The RoleBinding connects it to the ServiceAccount, and both are namespaced, so the permissions apply in `{{ns}}` only. `kubectl auth can-i --as` asks the API server whether that identity may do something, without running anything as it.
