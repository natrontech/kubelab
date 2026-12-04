`kubectl create deployment` creates a Deployment in one command. Run `kubectl create deployment --help` to see its flags.

---

You need three flags: `--image`, `--replicas` and `-n` for the namespace. Check the result with `kubectl get deployment -n earth`.

---

```bash
kubectl create deployment continents --image=redis:8.2-alpine --replicas=7 -n earth
```
