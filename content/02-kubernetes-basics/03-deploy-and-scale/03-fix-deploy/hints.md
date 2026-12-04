Run `kubectl describe deployment -n winter` and read it from top to bottom. Is the Deployment allowed to roll out?

---

The Deployment is paused. A paused Deployment does not roll out its pod template, so it creates no pods. `kubectl rollout` has a subcommand that ends a pause.

---

```bash
kubectl rollout resume deployment cold -n winter
```
