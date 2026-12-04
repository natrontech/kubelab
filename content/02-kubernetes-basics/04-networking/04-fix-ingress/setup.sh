#!/bin/bash
set -eu
ns=dev4
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: hello
  namespace: dev4
spec:
  replicas: 2
  selector:
    matchLabels:
      app: hello
  template:
    metadata:
      labels:
        app: hello
    spec:
      containers:
      - name: hello
        image: nginx:1.29-alpine
        ports:
        - containerPort: 80
---
apiVersion: v1
kind: Service
metadata:
  name: backend
  namespace: dev4
spec:
  selector:
    app: hello
  ports:
  - protocol: TCP
    port: 8080
    targetPort: 80
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: hello
  namespace: dev4
spec:
  ingressClassName: traefik
  rules:
  - host: dev4.kubelab.local
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: bckend
            port:
              number: 80
YAML
