Inside a namespace, a pod reaches a Service by its name through DNS. `kubectl exec` runs a command inside a pod.

---

The busybox image in `client` has `wget`. `wget -qO- http://server:1234` prints the response body. A redirect with `>` after the `kubectl exec` command writes to your terminal, not into the pod.

---

```bash
kubectl exec client -n exercise -- wget -qO- http://server:1234 > /root/output.txt
```
