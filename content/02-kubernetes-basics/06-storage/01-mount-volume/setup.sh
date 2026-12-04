#!/bin/bash
set -eu
ns=logs
# Make sure the host file exists. Systems with journald have no /var/log/syslog.
[ -e /var/log/syslog ] || echo "$(date -Is) kubelab: log file created for the storage exercise" > /var/log/syslog
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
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
YAML
