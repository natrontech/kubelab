```bash
kubectl create serviceaccount {{sa}} -n {{ns}}
kubectl get serviceaccounts -n {{ns}}
```

Every namespace already has a ServiceAccount called `default`, which Pods use if you do not name another one. A dedicated ServiceAccount lets you give one workload exactly the permissions it needs.
