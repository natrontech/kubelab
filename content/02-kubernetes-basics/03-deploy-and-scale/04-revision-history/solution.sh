#!/bin/bash
set -eu
kubectl apply -f - <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: sun
  namespace: summer
spec:
  replicas: 2
  revisionHistoryLimit: 4
  selector:
    matchLabels:
      app: sun
  template:
    metadata:
      labels:
        app: sun
    spec:
      containers:
      - name: httpd
        image: httpd:2.4-alpine
YAML
