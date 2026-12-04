#!/bin/bash
set -eu
ns=winter
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: cold
  namespace: winter
  labels:
    country: switzerland
    state: bern
    city: bern
spec:
  replicas: 3
  paused: true
  selector:
    matchLabels:
      app: winter
  template:
    metadata:
      labels:
        app: winter
    spec:
      containers:
      - name: winter
        image: nginx:1.29-alpine
        ports:
        - containerPort: 80
YAML
