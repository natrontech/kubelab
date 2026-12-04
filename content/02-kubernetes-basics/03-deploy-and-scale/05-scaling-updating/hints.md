You need two `kubectl` subcommands: one changes the number of replicas, one changes the image of a container.

---

`kubectl set image` needs the container name. Find it with `kubectl get deployment hot -n summer -o jsonpath='{.spec.template.spec.containers[*].name}'`. Follow the rollout with `kubectl rollout status`.

---

```bash
kubectl scale deployment hot -n summer --replicas=3
kubectl set image deployment/hot -n summer summer=nginx:1.29-alpine
kubectl rollout status deployment/hot -n summer
```

If a rollout fails, `kubectl rollout undo deployment/hot -n summer` goes back to the previous revision.
