#!/bin/bash
set -e
ns=advanced-lab
# Deployment: the image tag has a typo, and it runs 1 replica.
kubectl -n $ns set image deployment/advanced-deployment nginx=nginx:1.29-alpine
kubectl -n $ns scale deployment/advanced-deployment --replicas=3
# Service: port 8080, target port stays 80.
kubectl -n $ns patch service advanced-svc --type=json -p='[{"op":"replace","path":"/spec/ports/0/port","value":8080}]'
# ConfigMap and Secret.
kubectl -n $ns patch configmap advanced-config --type=merge -p '{"data":{"advanced-config-key":"advanced-value"}}'
kubectl -n $ns patch secret app-secret --type=merge -p '{"stringData":{"password":"S3cure-Passw0rd"}}'
# Storage: grow the PV, then recreate the PVC with the PV's storage class.
kubectl patch pv misconfigured-pv -p '{"spec":{"capacity":{"storage":"2Gi"}}}'
kubectl -n $ns delete pvc misconfigured-pvc
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: misconfigured-pvc
  namespace: advanced-lab
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: nfs-data
  resources:
    requests:
      storage: 2Gi
YAML
kubectl -n $ns rollout status deployment/advanced-deployment --timeout=120s
kubectl -n $ns get deployment,service,configmap,secret,pvc
