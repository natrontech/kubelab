```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: web
  namespace: web-services
spec:
  replicas: 2
  selector:
    matchLabels:
      app: web
  template:
    metadata:
      labels:
        app: web
    spec:
      containers:
      - name: nginx
        image: nginx:1.29-alpine
        ports:
        - containerPort: 80
        readinessProbe:
          tcpSocket:
            port: 80
          initialDelaySeconds: 5
          periodSeconds: 10
```

```bash
kubectl apply -f web.yaml
```

The kubelet waits 5 seconds, then opens a TCP connection to port 80 every 10 seconds. Only when the connection succeeds does it mark the container as ready, and only ready Pods receive traffic from a Service.
