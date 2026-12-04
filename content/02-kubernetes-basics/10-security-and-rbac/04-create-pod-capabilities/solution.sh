#!/bin/bash
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: clock
  namespace: time
spec:
  containers:
  - name: clock
    image: nginx:1.29-alpine
    securityContext:
      capabilities:
        add: ["SYS_TIME"]
EOF
