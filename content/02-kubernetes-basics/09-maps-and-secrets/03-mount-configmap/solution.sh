#!/bin/bash
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: simple-pod
  namespace: pink
spec:
  containers:
  - name: simple-pod
    image: nginx:1.29-alpine
    volumeMounts:
    - name: web-server-data-volume
      mountPath: /data
  volumes:
  - name: web-server-data-volume
    configMap:
      name: web-server-data
EOF
