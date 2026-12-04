A Service finds its pods through a label selector. Check the labels and the container port of the pods with `kubectl get pods -n dev2 --show-labels` and `kubectl describe deployment hello -n dev2`.

---

`port` is where the Service listens. `targetPort` is the port inside the pod. `kubectl expose deployment` creates a Service with the selector of the Deployment.

---

```bash
kubectl expose deployment hello -n dev2 --type=ClusterIP --port=8080 --target-port=8080
```
