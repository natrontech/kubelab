Apply the database, the web app, both Services and the NetworkPolicy:

```bash
kubectl -n atlantis apply -f - <<'EOF'
apiVersion: apps/v1
kind: Deployment
metadata:
  name: db-backend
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
          env:
            - name: POSTGRES_USER
              valueFrom:
                secretKeyRef: {name: guardian-secret, key: username}
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef: {name: guardian-secret, key: password}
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
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web-app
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
          env:
            - name: DB_HOST
              value: db-backend
            - name: DB_USERNAME
              valueFrom:
                secretKeyRef: {name: guardian-secret, key: username}
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef: {name: guardian-secret, key: password}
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
EOF
```

`secretKeyRef` keeps the credentials in the Secret, so they never appear in the Deployment, and `envFrom` turns every key of the ConfigMap into a variable. The `Recreate` strategy stops the old database pod before a new one mounts the same ReadWriteOnce volume. Once a NetworkPolicy selects the `db-backend` pods, they accept only the traffic its rules allow, here TCP 5432 from the `web-app` pods.
