The opposite of `kubectl create` is also a kubectl subcommand. Look at what is inside the namespace first with `kubectl get all,configmaps -n hello`.

---

`kubectl delete <type> <name>` removes a resource. The type here is `namespace`. kubectl waits until the namespace and its content are gone.

---

```bash
kubectl delete namespace hello
```
