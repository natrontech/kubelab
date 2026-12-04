Give a ServiceAccount permissions on Pods in one namespace. A Role lists what is allowed, and a RoleBinding grants the Role to a subject.

- Namespace for all objects: `team-a`
- ServiceAccount: `pod-reader`
- Role: `pod-role` with these rules:

```yaml
rules:
- apiGroups: [""]
  resources: ["pods"]
  verbs: ["get", "list", "create", "update", "delete"]
```

- RoleBinding: `pod-role-binding`, binds the Role `pod-role` to the ServiceAccount `pod-reader`
