#!/bin/bash
set -eu
kubectl apply -f - <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: debugger
  namespace: dev-team
spec:
  replicas: 1
  selector:
    matchLabels:
      app: debugger
  template:
    metadata:
      labels:
        app: debugger
    spec:
      containers:
      - name: busybox
        image: busybox:1.37
        command: ["sleep", "86400"]
        volumeMounts:
        - name: data
          mountPath: /data
      volumes:
      - name: data
        emptyDir: {}
YAML
kubectl rollout status deployment/debugger -n dev-team --timeout=120s

kubectl exec deploy/debugger -n dev-team -- sh -c 'echo "Hello World" > /data/hello.txt'
# busybox ignores SIGTERM, so deleting the pod takes up to 30 seconds.
kubectl delete pod -n dev-team -l app=debugger
kubectl wait --for=condition=Ready pod -l app=debugger -n dev-team --timeout=120s

if kubectl exec deploy/debugger -n dev-team -- test -f /data/hello.txt; then
  echo yes > /root/survived.txt
else
  echo no > /root/survived.txt
fi
