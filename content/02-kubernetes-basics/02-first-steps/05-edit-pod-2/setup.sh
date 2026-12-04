#!/bin/bash
set -e
kubectl create namespace social --dry-run=client -o yaml | kubectl apply -f -
if [ "$(kubectl -n social get pod frontend -o jsonpath='{.spec.containers[*].name}' 2>/dev/null)" != part1 ]; then
  kubectl -n social delete pod frontend --ignore-not-found --now
fi
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: frontend
  namespace: social
  labels:
    app: frontend
    tier: web
    release: 2024-11-f7c2a91e
    team: growth-squad-3
spec:
  terminationGracePeriodSeconds: 2
  containers:
    - name: part1
      image: nginx:1.29-alpine
YAML
