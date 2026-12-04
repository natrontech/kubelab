Look at each resource with `kubectl get` and `kubectl describe`, and compare it with the list. `kubectl get events -n advanced-lab` and the pod status tell you why the Deployment is not ready. A PVC binds only to a PV with the same storage class and enough capacity.

---

- Deployment: `kubectl set image` and `kubectl scale`.
- Service, ConfigMap, Secret and PV: `kubectl patch` or `kubectl edit`. In a Secret, `stringData` takes plain text.
- PVC: `storageClassName` cannot change after creation. Delete the PVC and create it again with the right class.

---

```bash
kubectl -n advanced-lab set image deployment/advanced-deployment nginx=nginx:1.29-alpine
kubectl -n advanced-lab scale deployment/advanced-deployment --replicas=3
kubectl -n advanced-lab patch service advanced-svc --type=json -p='[{"op":"replace","path":"/spec/ports/0/port","value":8080}]'
kubectl patch pv misconfigured-pv -p '{"spec":{"capacity":{"storage":"2Gi"}}}'
```

Then fix the ConfigMap and the Secret with `kubectl patch ... --type=merge`, and recreate the PVC with `storageClassName: nfs-data`.
