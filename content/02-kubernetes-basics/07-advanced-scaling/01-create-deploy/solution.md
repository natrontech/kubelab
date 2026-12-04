```bash
kubectl create deployment appdata --image=httpd:2.4-alpine --replicas=2 -n world --dry-run=client -o yaml > appdata.yaml
# replace "strategy: {}" with "strategy: {type: Recreate}"
kubectl apply -f appdata.yaml
```

The resulting manifest:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: appdata
  namespace: world
spec:
  replicas: 2
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: appdata
  template:
    metadata:
      labels:
        app: appdata
    spec:
      containers:
      - name: httpd
        image: httpd:2.4-alpine
        ports:
        - containerPort: 80
```

The default strategy `RollingUpdate` replaces Pods step by step, so old and new versions run side by side for a while. `Recreate` scales the old ReplicaSet to zero first and then starts the new one. Use it when two versions must never run at the same time, and accept a short downtime.
