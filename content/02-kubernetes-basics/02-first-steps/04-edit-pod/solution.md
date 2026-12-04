```bash
kubectl label pod wordpress security=404 -n shop
kubectl get pod wordpress -n shop --show-labels
```

Labels are metadata, so Kubernetes updates them on the running pod without a restart. With `kubectl edit pod wordpress -n shop` you get the same result by adding `security: "404"` under `metadata.labels`. The quotes are needed there because YAML would otherwise read 404 as a number.
