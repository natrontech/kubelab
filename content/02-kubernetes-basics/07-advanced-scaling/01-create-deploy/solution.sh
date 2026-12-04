#!/bin/bash
kubectl apply -f - <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: appdata
  namespace: world
spec:
  replicas: 2
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: appdata
  template:
    metadata:
      labels:
        app: appdata
    spec:
      containers:
      - name: httpd
        image: httpd:2.4-alpine
        ports:
        - containerPort: 80
EOF
