`kubectl run` creates a single pod. It needs a name and an image. Do not forget the namespace.

---

The syntax is `kubectl run <name> --image=<image> -n <namespace>`. Check the result with `kubectl get pods -n app1`.

---

```bash
kubectl run simple-pod --image=nginx:1.29-alpine -n app1
```
