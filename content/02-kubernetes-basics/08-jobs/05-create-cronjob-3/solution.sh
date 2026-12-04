#!/bin/bash
kubectl apply -f - <<'EOF'
apiVersion: batch/v1
kind: CronJob
metadata:
  name: release
  namespace: development
spec:
  schedule: "45 3 1 * *"
  successfulJobsHistoryLimit: 6
  jobTemplate:
    spec:
      template:
        spec:
          containers:
          - name: release
            image: busybox:1.37
            command: ["echo", "Releasing"]
          restartPolicy: OnFailure
EOF
