#!/bin/bash
kubectl get namespace myapp >/dev/null 2>&1 || kubectl create namespace myapp
kubectl delete deployment myapp -n myapp --ignore-not-found --cascade=foreground

kubectl apply -f - <<'EOF'
apiVersion: v1
kind: Pod
metadata:
  name: postgres
  namespace: myapp
  labels:
    app: postgres
spec:
  containers:
  - name: postgres
    image: postgres:17-alpine
    ports:
    - containerPort: 5432
    env:
    - name: POSTGRES_USER
      value: myuser
    - name: POSTGRES_PASSWORD
      value: mypassword
    - name: POSTGRES_DB
      value: mydatabase
    volumeMounts:
    - name: data
      mountPath: /var/lib/postgresql/data
  volumes:
  - name: data
    emptyDir: {}
---
apiVersion: v1
kind: Service
metadata:
  name: postgres
  namespace: myapp
spec:
  selector:
    app: postgres
  ports:
  - name: postgres
    port: 5432
    targetPort: 5432
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: myapp
  namespace: myapp
spec:
  replicas: 1
  selector:
    matchLabels:
      app: myapp
  template:
    metadata:
      labels:
        app: myapp
    spec:
      containers:
      - name: myapp
        image: nginx:1.29-alpine
        ports:
        - containerPort: 80
EOF
exit 0
