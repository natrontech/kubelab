#!/bin/bash
set -eu
ns=test2
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
apiVersion: v1
kind: LimitRange
metadata:
  name: min-max-mem-policy
  namespace: test2
spec:
  limits:
  - type: Container
    min:
      memory: 300Mi
    max:
      memory: 350Mi
YAML
