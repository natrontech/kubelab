#!/bin/bash
set -eu
ns=castle
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: knights
  namespace: castle
  labels:
    country: switzerland
    state: bern
    city: bern
spec:
  replicas: 1
  selector:
    matchLabels:
      app: knights
  template:
    metadata:
      labels:
        app: knights
    spec:
      containers:
      - name: knights
        image: nginx:1.29-alpine
        ports:
        - containerPort: 80
YAML
