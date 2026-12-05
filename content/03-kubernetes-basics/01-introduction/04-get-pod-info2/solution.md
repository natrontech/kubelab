```bash
kubectl describe pod {{pod}} -n {{ns}} | grep Image:
kubectl get pod {{pod}} -n {{ns}} -o jsonpath='{.spec.containers[0].image}' > ~/exercise/pod_image.txt
```

`describe` is the quick way for a person to read a pod. The JSONPath query reads the `image` field of the first container in the pod spec and prints nothing else, so you can redirect it straight into the file.
