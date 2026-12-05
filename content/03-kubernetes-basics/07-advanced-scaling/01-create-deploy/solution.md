```bash
kubectl create deployment {{app}} --image=httpd:2.4-alpine --replicas={{replicas}} -n {{ns}} --dry-run=client -o yaml > {{app}}.yaml
# replace "strategy: {}" with "strategy: {type: Recreate}"
kubectl apply -f {{app}}.yaml
```

The resulting manifest:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{app}}
  namespace: {{ns}}
spec:
  replicas: {{replicas}}
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: {{app}}
  template:
    metadata:
      labels:
        app: {{app}}
    spec:
      containers:
      - name: httpd
        image: httpd:2.4-alpine
        ports:
        - containerPort: 80
```

The default strategy `RollingUpdate` replaces Pods step by step, so old and new versions run side by side for a while. `Recreate` scales the old ReplicaSet to zero first and then starts the new one. Use it when two versions must never run at the same time, and accept a short downtime.
