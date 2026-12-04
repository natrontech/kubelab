Try `kubectl edit pod frontend -n social` and change the name. The API server rejects it: container names are immutable. You need a new pod with the same content and the new container name.

---

`kubectl get pod frontend -n social -o yaml > frontend.yaml` saves the full pod, labels included. Change the container name in that file. `kubectl replace --force -f frontend.yaml` deletes the old pod and creates the new one in one step.

---

```bash
kubectl get pod frontend -n social -o yaml > frontend.yaml
sed -i 's/name: part1$/name: frontend-p1/' frontend.yaml
kubectl replace --force -f frontend.yaml
```
