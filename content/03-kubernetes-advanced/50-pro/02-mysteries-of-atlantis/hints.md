Look at what exists: `kubectl get configmap,secret,pvc -n atlantis` and `kubectl describe` on each. `kubectl create deployment --dry-run=client -o yaml` gives you a manifest to extend. Env values from a Secret use `valueFrom.secretKeyRef`. A whole ConfigMap goes in with `envFrom`.

---

- `kubectl set env deployment/web-app --from=secret/guardian-secret --prefix=DB_` creates `DB_USERNAME` and `DB_PASSWORD` as secret references.
- `kubectl expose deployment <name> --name=<service> --port=<port>` creates a Service with the right selector.
- The volume needs two parts: `volumes` with `persistentVolumeClaim.claimName`, and `volumeMounts` in the container.
- The NetworkPolicy selects the database pods in `spec.podSelector` and lists the web pods under `ingress.from.podSelector`.

---

The NetworkPolicy, if your pods carry the labels `app: db-backend` and `app: web-app`:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-access-policy
  namespace: atlantis
spec:
  podSelector:
    matchLabels:
      app: db-backend
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: web-app
      ports:
        - protocol: TCP
          port: 5432
```
