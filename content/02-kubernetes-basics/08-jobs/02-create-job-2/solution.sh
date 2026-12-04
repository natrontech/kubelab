#!/bin/bash
kubectl apply -f - <<'EOF'
apiVersion: batch/v1
kind: Job
metadata:
  name: update-web
  namespace: updates-dev
spec:
  completions: 3
  parallelism: 2
  template:
    spec:
      containers:
      - name: update-web
        image: busybox:1.37
        command: ["/bin/sh", "-c"]
        args: ["echo Updating web"]
      restartPolicy: Never
EOF
