```bash
kubectl label pod {{pod}} security={{code}} -n {{ns}}
kubectl get pod {{pod}} -n {{ns}} --show-labels
```

Labels are metadata, so Kubernetes updates them on the running pod without a restart. With `kubectl edit pod {{pod}} -n {{ns}}` you get the same result by adding `security: "{{code}}"` under `metadata.labels`. The quotes are needed there because YAML would otherwise read {{code}} as a number.
