```bash
kubectl get pods -n {{ns}}
kubectl get pods -n {{ns}} -o jsonpath='{.items[0].metadata.name}' > ~/exercise/pod_name.txt
```

Pods live in namespaces, and kubectl only looks at the `default` namespace unless you pass `-n`. The JSONPath expression reads the name of the first pod in the list. Writing the name from the table output with `echo {{pod}} > ~/exercise/pod_name.txt` works too.
