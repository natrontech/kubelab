```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{app}}
  namespace: {{ns}}
spec:
  replicas: {{replicas}}
  selector:
    matchLabels:
      app: {{app}}
  template:
    metadata:
      labels:
        app: {{app}}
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
kubectl apply -f {{app}}.yaml
```

The kubelet waits 5 seconds, then opens a TCP connection to port 80 every 10 seconds. Only when the connection succeeds does it mark the container as ready, and only ready Pods receive traffic from a Service.
