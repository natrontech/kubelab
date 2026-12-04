#!/bin/bash
set -e
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Namespace
metadata:
  name: shop
---
apiVersion: v1
kind: Pod
metadata:
  name: wordpress
  namespace: shop
  labels:
    run: wordpress
spec:
  containers:
    - name: wordpress
      image: nginx:1.29-alpine
YAML
kubectl -n shop label pod wordpress security- >/dev/null 2>&1 || true
