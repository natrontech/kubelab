Find and fix the misconfigurations in the namespace `{{ns}}`. Every resource exists, but each one is set up wrong. Read more in [kubectl Quick Reference](https://kubernetes.io/docs/reference/kubectl/quick-reference/).

## Requirements

- Deployment `advanced-deployment` runs the image `nginx:1.29-alpine` with {{replicas}} ready replicas.
- Service `advanced-svc` listens on port `{{port}}` and still forwards to port `80` of the pods.
- ConfigMap `advanced-config` has the key `advanced-config-key` with the value `advanced-value`.
- Secret `app-secret` has the keys `username` and `password`, both not empty.
- PersistentVolume `{{pv}}` has a capacity of `2Gi`.
- PersistentVolumeClaim `misconfigured-pvc` uses the storage class `nfs-data` and is bound to `{{pv}}`.
