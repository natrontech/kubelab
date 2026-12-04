#!/bin/bash
set -eu
ns=winter
# Start from an empty namespace. Force-deleting the pods keeps this fast.
kubectl delete namespace "$ns" --ignore-not-found --wait=false
kubectl delete pods --all -n "$ns" --force --grace-period=0 >/dev/null 2>&1 || true
kubectl wait --for=delete "namespace/$ns" --timeout=120s >/dev/null 2>&1 || true
kubectl create namespace "$ns"

kubectl apply -f - <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: snow
  namespace: winter
  labels:
    season: winter
spec:
  restartPolicy: Never
  initContainers:
  - name: prepare-file
    image: busybox:1.37
    command: ["/bin/sh", "-c"]
    args: ["echo 'Snowflakes are unique!' > /data-dir/wrong-data.txt"]
    volumeMounts:
    - mountPath: /data-dir
      name: workdir
  containers:
  - name: process-file
    image: busybox:1.37
    command: ["/bin/sh", "-c"]
    args: ["cat /data-dir/data.txt || echo 'Unable to read file'"]
    volumeMounts:
    - mountPath: /data-dir
      name: workdir
  volumes:
  - name: workdir
    emptyDir: {}
YAML
