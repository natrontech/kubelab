A Service sends traffic to the pods that match its selector. Compare `Selector` and `Endpoints` in `kubectl describe service frontend -n images` with `kubectl get pods -n images --show-labels`.

---

The selector of the Service has a typo. `kubectl set selector` replaces the whole selector of a Service.

---

```bash
kubectl set selector service frontend -n images application=demo1
```
