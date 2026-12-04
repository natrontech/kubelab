#!/bin/bash
set -eu
ns=summer
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: hot
  namespace: summer
  labels:
    region: sahara
    nature: desert
spec:
  replicas: 5
  selector:
    matchLabels:
      climate: summer
  template:
    metadata:
      labels:
        climate: summer
    spec:
      containers:
      - name: summer
        image: nginx:1.28-alpine
        ports:
        - containerPort: 80
YAML
