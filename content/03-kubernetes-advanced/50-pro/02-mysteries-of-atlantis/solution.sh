#!/bin/bash
set -euo pipefail
ns=atlantis
kubectl -n $ns apply -f - <<'YAML'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: db-backend
  labels:
    app: db-backend
spec:
  replicas: 1
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: db-backend
  template:
    metadata:
      labels:
        app: db-backend
    spec:
      containers:
        - name: postgres
          image: postgres:17-alpine
          ports:
            - containerPort: 5432
          env:
            - name: POSTGRES_USER
              valueFrom:
                secretKeyRef:
                  name: guardian-secret
                  key: username
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: guardian-secret
                  key: password
          envFrom:
            - configMapRef:
                name: oracle-inscription
          volumeMounts:
            - name: data
              mountPath: /var/lib/postgresql/data
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: database-artifact
---
apiVersion: v1
kind: Service
metadata:
  name: db-backend
spec:
  selector:
    app: db-backend
  ports:
    - port: 5432
      targetPort: 5432
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-app
  labels:
    app: web-app
spec:
  replicas: 1
  selector:
    matchLabels:
      app: web-app
  template:
    metadata:
      labels:
        app: web-app
    spec:
      containers:
        - name: nginx
          image: nginx:1.29-alpine
          ports:
            - containerPort: 80
          env:
            - name: DB_HOST
              value: db-backend
            - name: DB_USERNAME
              valueFrom:
                secretKeyRef:
                  name: guardian-secret
                  key: username
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: guardian-secret
                  key: password
---
apiVersion: v1
kind: Service
metadata:
  name: web-service
spec:
  selector:
    app: web-app
  ports:
    - port: 80
      targetPort: 80
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: db-access-policy
spec:
  podSelector:
    matchLabels:
      app: db-backend
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: web-app
      ports:
        - protocol: TCP
          port: 5432
YAML
kubectl -n $ns rollout status deployment/db-backend --timeout=180s
kubectl -n $ns rollout status deployment/web-app --timeout=60s
kubectl -n $ns get deployment,service,networkpolicy,pvc
