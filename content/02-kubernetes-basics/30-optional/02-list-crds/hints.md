CRDs are cluster-wide objects. `kubectl get` lists them like any other resource, with the short name `crds`.
---
`kubectl get crds` prints a header line. `--no-headers` removes it, and `wc -l` counts lines.
---
```bash
kubectl get crds --no-headers | wc -l > ~/exercise/crd_count.txt
```
