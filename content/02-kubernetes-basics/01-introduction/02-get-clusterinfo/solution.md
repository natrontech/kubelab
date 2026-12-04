```bash
kubectl get nodes
kubectl get nodes --no-headers | wc -l > ~/exercise/clusterinfo.txt
```

`kubectl get nodes` lists every node, the control plane included. Without the header line, each output line is one node, so `wc -l` returns the node count.
