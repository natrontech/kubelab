#!/bin/bash
set -e
ns=advanced-lab
kubectl create namespace $ns --dry-run=client -o yaml | kubectl apply -f -
# Start from a clean state. The PV is cluster-scoped and stays bound otherwise.
kubectl -n $ns delete deployment/advanced-deployment service/advanced-svc configmap/advanced-config secret/app-secret pvc/misconfigured-pvc --ignore-not-found
kubectl delete pv misconfigured-pv --ignore-not-found
kubectl apply -f - <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: advanced-deployment
  namespace: advanced-lab
  labels:
    app: advanced-deployment
spec:
  replicas: 1
  selector:
    matchLabels:
      app: advanced-deployment
  template:
    metadata:
      labels:
        app: advanced-deployment
    spec:
      containers:
        - name: nginx
          image: nginx:1.29-alpnie
          ports:
            - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: advanced-svc
  namespace: advanced-lab
spec:
  selector:
    app: advanced-deployment
  ports:
    - name: http
      port: 80
      targetPort: 80
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: advanced-config
  namespace: advanced-lab
data:
  config-key: wrong-value
---
apiVersion: v1
kind: Secret
metadata:
  name: app-secret
  namespace: advanced-lab
type: Opaque
stringData:
  username: admin
---
apiVersion: v1
kind: PersistentVolume
metadata:
  name: misconfigured-pv
spec:
  capacity:
    storage: 1Gi
  accessModes:
    - ReadWriteOnce
  persistentVolumeReclaimPolicy: Retain
  storageClassName: nfs-data
  hostPath:
    path: /tmp/kubelab/misconfigured-pv
    type: DirectoryOrCreate
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: misconfigured-pvc
  namespace: advanced-lab
spec:
  accessModes:
    - ReadWriteOnce
  storageClassName: manual
  resources:
    requests:
      storage: 2Gi
YAML
