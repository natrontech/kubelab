```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: {{policy}}
  namespace: {{ns}}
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
      port: {{port}}
```

```bash
kubectl apply -f {{policy}}.yaml
ip=$(kubectl get pod db -n {{ns}} -o jsonpath='{.status.podIP}')
kubectl exec -n {{ns}} web -- nc -z -w 2 $ip {{port}}     # works
kubectl exec -n {{ns}} other -- nc -z -w 2 $ip {{port}}   # times out
```

The policy selects the database Pods, so they deny all incoming traffic by default. The single rule then allows exactly one source and one port: `from` and `ports` in the same rule must both match. The `podSelector` in `from` has no `namespaceSelector`, so it only matches Pods in the namespace `{{ns}}`.
