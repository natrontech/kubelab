kubectl has a subcommand made for labels. You can also change the pod's `metadata.labels` with `kubectl edit`.

---

The syntax is `kubectl label <type> <name> key=value -n <namespace>`. `kubectl get pod wordpress -n shop --show-labels` shows the result. If you use `kubectl edit`, quote the value (`"404"`): label values are strings. `export KUBE_EDITOR=nano` switches the editor to nano.

---

```bash
kubectl label pod wordpress security=404 -n shop
```
