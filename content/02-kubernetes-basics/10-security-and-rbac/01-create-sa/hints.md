ServiceAccounts are namespaced objects, and `kubectl create` has a subcommand for them.
---
Run `kubectl create serviceaccount --help` and remember the `-n` flag for the namespace. The short name is `sa`.
---
```bash
kubectl create serviceaccount helpdesk -n management
```
