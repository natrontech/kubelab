#!/bin/bash
kubectl get namespace api >/dev/null 2>&1 || kubectl create namespace api
kubectl delete deployment myapp -n api --ignore-not-found --cascade=foreground

kubectl apply -f - <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: myapp
  namespace: api
  annotations:
    kubernetes.io/change-cause: "deploy nginx 1.29"
spec:
  replicas: 2
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: myapp
  template:
    metadata:
      labels:
        app: myapp
    spec:
      terminationGracePeriodSeconds: 2
      containers:
      - name: myapp
        image: nginx:1.29-alpine
        ports:
        - containerPort: 80
EOF

# Wait until revision 1 has its ReplicaSet, then roll out the broken update.
for _ in $(seq 1 40); do
  [ -n "$(kubectl get replicaset -n api -l app=myapp -o name)" ] && break
  sleep 0.25
done
kubectl patch deployment myapp -n api -p '{"metadata":{"annotations":{"kubernetes.io/change-cause":"update nginx"}},"spec":{"template":{"spec":{"containers":[{"name":"myapp","image":"nginx:1.92-alpine"}]}}}}'

# Recreate stops the old Pods before it creates revision 2. Wait for it, so the history is complete.
for _ in $(seq 1 60); do
  [ "$(kubectl get replicaset -n api -l app=myapp -o name | wc -l)" -ge 2 ] && break
  sleep 0.5
done
exit 0
