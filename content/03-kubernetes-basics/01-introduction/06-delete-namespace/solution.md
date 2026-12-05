```bash
kubectl get configmaps -n {{ns}}
kubectl delete namespace {{ns}}
```

Deleting a namespace deletes every resource inside it, here the ConfigMap `greeting`. The namespace shows the phase `Terminating` until its content is cleaned up. Be careful with this command in a real cluster.
