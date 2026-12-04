```bash
kubectl create configmap webserver-data -n blue --from-literal=background=red --from-literal=title=hello
```

Each `--from-literal` adds one entry to the `data` field of the ConfigMap. Pods can read these entries as environment variables or as files in a volume.
