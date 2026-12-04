#!/bin/bash
set -e
mkdir -p ~/exercise
cat > ~/exercise/simple-pod.yaml <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: simple-pod
  namespace: app2
spec:
  containers:
    - name: redis
      image: redis:8.2-alpine
YAML
kubectl apply -f ~/exercise/simple-pod.yaml
kubectl -n app2 wait --for=condition=Ready pod/simple-pod --timeout=120s
kubectl get pods -n app2
