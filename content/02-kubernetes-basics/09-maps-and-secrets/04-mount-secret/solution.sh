#!/bin/bash
kubectl describe secret web-server-secrets -n purple
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: simple-pod
  namespace: purple
spec:
  containers:
  - name: simple-pod
    image: nginx:1.29-alpine
    volumeMounts:
    - name: web-server-secret-volume
      mountPath: /secret
  volumes:
  - name: web-server-secret-volume
    secret:
      secretName: web-server-secrets
EOF
