```bash
kubectl create serviceaccount helpdesk -n management
kubectl get serviceaccounts -n management
```

Every namespace already has a ServiceAccount called `default`, which Pods use if you do not name another one. A dedicated ServiceAccount lets you give one workload exactly the permissions it needs.
