#!/bin/bash
set -e
mkdir -p ~/exercise
rm -f ~/exercise/pod_image.txt
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Namespace
metadata:
  name: prod-data
---
apiVersion: v1
kind: Pod
metadata:
  name: myapp53
  namespace: prod-data
  labels:
    app: myapp53
spec:
  containers:
    - name: myapp53
      image: redis:8.2-alpine
YAML
