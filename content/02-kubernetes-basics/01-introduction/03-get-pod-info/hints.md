`kubectl get pods` only shows the namespace you are in, which is `default`. You have to tell kubectl which namespace to look at.

---

`-n myspace` (or `--namespace myspace`) selects the namespace. `-o name` prints `pod/<name>`, and `-o jsonpath='{.items[0].metadata.name}'` prints only the name.

---

```bash
kubectl get pods -n myspace -o jsonpath='{.items[0].metadata.name}' > ~/exercise/pod_name.txt
```
