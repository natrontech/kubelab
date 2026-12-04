#!/bin/bash
kubectl run uid-test -n zoo --image=nginxinc/nginx-unprivileged:1.29-alpine --restart=Never --command -- id
kubectl wait pod uid-test -n zoo --for=jsonpath='{.status.phase}'=Succeeded --timeout=120s
kubectl logs uid-test -n zoo
kubectl delete pod uid-test -n zoo --now
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: lion
  namespace: zoo
spec:
  securityContext:
    runAsUser: 101
  containers:
  - name: lion
    image: nginxinc/nginx-unprivileged:1.29-alpine
EOF
