#!/bin/bash
set -eu
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Service
metadata:
  name: hello
  namespace: dev2
spec:
  type: ClusterIP
  selector:
    app: hello
  ports:
  - name: http
    port: 8080
    targetPort: 8080
YAML
