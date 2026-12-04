`kubectl describe pod messenger -n test` shows why the scheduler cannot place the pod. Compare it with the memory the node has: `kubectl describe node`.

---

The container requests far more memory than the node has. Lower the request. Kubernetes can resize the resources of a pod in place with `kubectl patch pod ... --subresource resize`. You can also export the pod, change the request and recreate it with `kubectl replace --force -f`.

---

```bash
kubectl patch pod messenger -n test --subresource resize \
  -p '{"spec":{"containers":[{"name":"web","resources":{"requests":{"memory":"64Mi"}}}]}}'
```
