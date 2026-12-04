Compare the backend in `kubectl describe ingress hello -n dev4` with the output of `kubectl get service -n dev4`. Check both the name and the port.

---

There are two mistakes in the Ingress backend: the Service name and the Service port. Fix both with `kubectl edit ingress hello -n dev4`.

---

```bash
kubectl patch ingress hello -n dev4 --type=json -p '[
  {"op": "replace", "path": "/spec/rules/0/http/paths/0/backend/service/name", "value": "backend"},
  {"op": "replace", "path": "/spec/rules/0/http/paths/0/backend/service/port/number", "value": 8080}
]'
```
