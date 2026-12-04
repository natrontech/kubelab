```bash
kubectl create serviceaccount pod-reader -n team-a
kubectl create role pod-role -n team-a --verb=get,list,create,update,delete --resource=pods
kubectl create rolebinding pod-role-binding -n team-a --role=pod-role --serviceaccount=team-a:pod-reader
kubectl auth can-i get pods -n team-a --as=system:serviceaccount:team-a:pod-reader
```

The same objects as YAML:

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: pod-reader
  namespace: team-a
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: pod-role
  namespace: team-a
rules:
- apiGroups: [""]
  resources: ["pods"]
  verbs: ["get", "list", "create", "update", "delete"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: pod-role-binding
  namespace: team-a
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: pod-role
subjects:
- kind: ServiceAccount
  name: pod-reader
  namespace: team-a
```

A Role only describes permissions and grants nothing by itself. The RoleBinding connects it to the ServiceAccount, and both are namespaced, so the permissions apply in `team-a` only. `kubectl auth can-i --as` asks the API server whether that identity may do something, without running anything as it.
