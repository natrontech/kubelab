Find and fix the misconfigurations in the namespace `advanced-lab`. Every resource exists, but each one is set up wrong.

## Requirements

- Deployment `advanced-deployment` runs the image `nginx:1.29-alpine` with 3 ready replicas.
- Service `advanced-svc` listens on port `8080` and still forwards to port `80` of the pods.
- ConfigMap `advanced-config` has the key `advanced-config-key` with the value `advanced-value`.
- Secret `app-secret` has the keys `username` and `password`, both not empty.
- PersistentVolume `misconfigured-pv` has a capacity of `2Gi`.
- PersistentVolumeClaim `misconfigured-pvc` uses the storage class `nfs-data` and is bound to `misconfigured-pv`.
