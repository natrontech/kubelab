#!/bin/bash
kubectl create serviceaccount bird -n sky
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: fly
  namespace: sky
spec:
  serviceAccountName: bird
  containers:
  - name: fly
    image: nginx:1.29-alpine
EOF
