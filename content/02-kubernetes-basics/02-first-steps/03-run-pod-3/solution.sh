#!/bin/bash
set -e
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: hungry-server
  namespace: app3
spec:
  containers:
    - name: hungry-server
      image: nginx:1.29-alpine
      resources:
        limits:
          memory: 500Mi
          cpu: 500m
YAML
kubectl -n app3 wait --for=condition=Ready pod/hungry-server --timeout=120s
kubectl -n app3 get pod hungry-server -o jsonpath='{.spec.containers[0].resources}'
