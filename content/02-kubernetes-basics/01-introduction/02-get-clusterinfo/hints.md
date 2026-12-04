`kubectl get` lists resources of one type. Nodes are a resource type like pods.

---

`kubectl get nodes` prints one line per node plus a header line. `--no-headers` drops the header, and `wc -l` counts lines.

---

```bash
kubectl get nodes --no-headers | wc -l > ~/exercise/clusterinfo.txt
```
