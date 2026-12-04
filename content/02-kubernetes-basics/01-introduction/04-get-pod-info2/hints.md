`kubectl describe pod` prints the details of one pod, the image included. Remember the namespace.

---

`kubectl describe pod myapp53 -n prod-data` shows an `Image:` line. For scripts, `-o jsonpath='{.spec.containers[0].image}'` prints only the image.

---

```bash
kubectl get pod myapp53 -n prod-data -o jsonpath='{.spec.containers[0].image}' > ~/exercise/pod_image.txt
```
