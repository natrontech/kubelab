Find the name of the Deployment first with `kubectl get deployments -n castle`. `kubectl` has a subcommand made for changing the number of replicas.

---

`kubectl scale` takes the resource type, its name, the namespace and `--replicas`.

---

```bash
kubectl scale deployment knights -n castle --replicas=3
```
