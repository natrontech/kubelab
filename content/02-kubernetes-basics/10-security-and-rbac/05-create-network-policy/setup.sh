#!/bin/bash
kubectl get namespace database >/dev/null 2>&1 || kubectl create namespace database
kubectl delete networkpolicy --all -n database --ignore-not-found

# db listens on 3306 and 8080. web and other are clients for testing.
kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: db
  namespace: database
  labels:
    type: database
spec:
  terminationGracePeriodSeconds: 1
  containers:
  - name: db
    image: busybox:1.37
    command: ["sh", "-c", "mkdir -p /www && httpd -p 3306 -h /www && httpd -f -p 8080 -h /www"]
    ports:
    - containerPort: 3306
    - containerPort: 8080
---
apiVersion: v1
kind: Pod
metadata:
  name: web
  namespace: database
  labels:
    type: web
spec:
  terminationGracePeriodSeconds: 1
  containers:
  - name: web
    image: busybox:1.37
    command: ["sleep", "infinity"]
---
apiVersion: v1
kind: Pod
metadata:
  name: other
  namespace: database
  labels:
    type: other
spec:
  terminationGracePeriodSeconds: 1
  containers:
  - name: other
    image: busybox:1.37
    command: ["sleep", "infinity"]
EOF
exit 0
