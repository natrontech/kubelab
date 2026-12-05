```bash
kubectl create configmap {{cm}} -n {{ns}} --from-literal=background={{background}} --from-literal=title={{heading}}
```

Each `--from-literal` adds one entry to the `data` field of the ConfigMap. Pods can read these entries as environment variables or as files in a volume.
