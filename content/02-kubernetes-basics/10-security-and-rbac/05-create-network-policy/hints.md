A NetworkPolicy has a `podSelector` that chooses the Pods it protects. As soon as a Pod is selected by a policy with `policyTypes: [Ingress]`, all incoming traffic is denied unless an `ingress` rule allows it.
---
You need one `ingress` rule with two parts: `from` with a `podSelector` for the web Pods, and `ports` with TCP port 3306. Test it from the client Pods:

```bash
kubectl get pod db -n database -o wide
kubectl exec -n database web -- nc -z -w 2 <db-ip> 3306
```
---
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
