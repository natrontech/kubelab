#!/bin/bash
set -eu
kubectl replace --force -f - <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: logger
  namespace: logs
  labels:
    application: myapplication
spec:
  containers:
  - name: web
    image: nginx:1.29-alpine
    ports:
    - containerPort: 80
    volumeMounts:
    - name: logger-volume
      mountPath: /data/access.log
  volumes:
  - name: logger-volume
    hostPath:
      path: /var/log/syslog
      type: File
YAML
