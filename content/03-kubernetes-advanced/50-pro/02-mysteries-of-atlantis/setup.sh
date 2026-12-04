#!/bin/bash
set -e
ns=atlantis
kubectl create namespace $ns --dry-run=client -o yaml | kubectl apply -f -
# Remove what an earlier attempt built. The PVC keeps its data.
kubectl -n $ns delete deployment web-app db-backend --ignore-not-found
kubectl -n $ns delete service web-service db-backend --ignore-not-found
kubectl -n $ns delete networkpolicy --all
kubectl -n $ns delete pod --all --ignore-not-found --grace-period=1
kubectl -n $ns apply -f - <<'YAML'
apiVersion: v1
kind: ConfigMap
metadata:
  name: oracle-inscription
data:
  POSTGRES_DB: atlantis
---
apiVersion: v1
kind: Secret
metadata:
  name: guardian-secret
type: Opaque
data:
  username: YWRtaW4=
  password: U2VjcmV0UGFzc3dvcmQ=
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: database-artifact
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: local-path
  resources:
    requests:
      storage: 1Gi
YAML
