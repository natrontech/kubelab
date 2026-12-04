#!/bin/bash
set -eu
ns=images
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Service
metadata:
  name: frontend
  namespace: images
spec:
  selector:
    appilcation: demo1
  ports:
  - protocol: TCP
    port: 80
    targetPort: 80
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nginx-deployment
  namespace: images
  labels:
    app: nginx
spec:
  replicas: 3
  selector:
    matchLabels:
      application: demo1
  template:
    metadata:
      labels:
        application: demo1
    spec:
      containers:
      - name: nginx
        image: nginx:1.29-alpine
        ports:
        - containerPort: 80
YAML
