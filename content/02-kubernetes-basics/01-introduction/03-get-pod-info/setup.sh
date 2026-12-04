#!/bin/bash
set -e
mkdir -p ~/exercise
rm -f ~/exercise/pod_name.txt
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Namespace
metadata:
  name: myspace
---
apiVersion: v1
kind: Pod
metadata:
  name: prod-web-1
  namespace: myspace
  labels:
    app: web
spec:
  containers:
    - name: web
      image: nginx:1.29-alpine
YAML
