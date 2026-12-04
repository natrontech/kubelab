#!/bin/bash
set -eu
ns=prod
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: myapplication
  namespace: prod
  labels:
    application: myapplication
spec:
  containers:
  - name: data
    image: redis:8.2-alpine
    ports:
    - containerPort: 6379
  - name: web
    image: nignx:1.29-alpine
    ports:
    - containerPort: 80
YAML
