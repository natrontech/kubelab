```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-access
  namespace: database
spec:
  podSelector:
    matchLabels:
      type: database
  policyTypes:
  - Ingress
  ingress:
  - from:
    - podSelector:
        matchLabels:
          type: web
    ports:
    - protocol: TCP
      port: 3306
```

```bash
kubectl apply -f db-access.yaml
ip=$(kubectl get pod db -n database -o jsonpath='{.status.podIP}')
kubectl exec -n database web -- nc -z -w 2 $ip 3306     # works
kubectl exec -n database other -- nc -z -w 2 $ip 3306   # times out
```

The policy selects the database Pods, so they deny all incoming traffic by default. The single rule then allows exactly one source and one port: `from` and `ports` in the same rule must both match. The `podSelector` in `from` has no `namespaceSelector`, so it only matches Pods in the namespace `database`.
