#!/bin/bash
kubectl apply -f - <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: webservice
  namespace: team-b
spec:
  selector:
    matchLabels:
      app: webservice
  template:
    metadata:
      labels:
        app: webservice
    spec:
      nodeSelector:
        kubernetes.io/os: linux
      containers:
      - name: webservice
        image: nginx:1.29-alpine
EOF
