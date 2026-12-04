`kubectl get` lists the resources of one type in a namespace. The short name for Services is `svc`.

---

`wc -l` counts lines. Add `--no-headers` to `kubectl get`, so the header line is not counted. Redirect the output with `>` into the file.

---

```bash
kubectl get services -n dev --no-headers | wc -l > /root/services.txt
```
