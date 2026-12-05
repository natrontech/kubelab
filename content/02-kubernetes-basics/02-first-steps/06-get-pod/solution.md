```bash
kubectl get pods -n {{ns}} -l important=true
kubectl get pods -n {{ns}} -l important=true --no-headers | wc -l > ~/exercise/important_pods.txt
```

The API server filters the pods by the label selector before it returns them. Pods with `important=false` or without the label do not match. Deployments copy the labels of their pod template to every pod they create, so a selector finds all replicas.
