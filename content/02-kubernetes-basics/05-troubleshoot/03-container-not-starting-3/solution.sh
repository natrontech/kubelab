#!/bin/bash
set -eu
kubectl patch limitrange min-max-mem-policy -n test2 --type=json \
  -p '[{"op": "replace", "path": "/spec/limits/0/max/memory", "value": "500Mi"}]'
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: mapper
  namespace: test2
spec:
  containers:
  - name: mapper
    image: nginx:1.29-alpine
    resources:
      limits:
        memory: 400Mi
YAML
