Give a ServiceAccount permissions on Pods in one namespace. A Role lists what is allowed, and a RoleBinding grants the Role to a subject. Read more in [Using RBAC Authorization](https://kubernetes.io/docs/reference/access-authn-authz/rbac/).

- Namespace for all objects: `{{ns}}`
- ServiceAccount: `{{sa}}`
- Role: `{{role}}` with these rules:

```yaml
rules:
- apiGroups: [""]
  resources: ["pods"]
  verbs: ["get", "list", "create", "update", "delete"]
```

- RoleBinding: `{{role}}-binding`, binds the Role `{{role}}` to the ServiceAccount `{{sa}}`
