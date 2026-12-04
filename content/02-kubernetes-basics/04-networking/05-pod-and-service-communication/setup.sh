#!/bin/bash
set -eu
ns=exercise
rm -f /root/output.txt
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

# The server picks its number at start, so the pod spec does not reveal it.
kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: server
  namespace: exercise
  labels:
    app: server
spec:
  terminationGracePeriodSeconds: 1
  containers:
  - name: server
    image: busybox:1.37
    command:
    - sh
    - -c
    - mkdir -p /www && od -An -N2 -tu2 /dev/urandom | tr -d ' ' > /www/index.html && exec httpd -f -p 1234 -h /www
    ports:
    - containerPort: 1234
---
apiVersion: v1
kind: Pod
metadata:
  name: client
  namespace: exercise
spec:
  terminationGracePeriodSeconds: 1
  containers:
  - name: client
    image: busybox:1.37
    command: ["sleep", "86400"]
---
apiVersion: v1
kind: Service
metadata:
  name: server
  namespace: exercise
spec:
  selector:
    app: server
  ports:
  - port: 1234
    targetPort: 1234
YAML
