```bash
kubectl get configmaps -n hello
kubectl delete namespace hello
```

Deleting a namespace deletes every resource inside it, here the ConfigMap `greeting`. The namespace shows the phase `Terminating` until its content is cleaned up. Be careful with this command in a real cluster.
