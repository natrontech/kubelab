Save this manifest as `sun.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: sun
  namespace: summer
spec:
  replicas: 2
  revisionHistoryLimit: 4
  selector:
    matchLabels:
      app: sun
  template:
    metadata:
      labels:
        app: sun
    spec:
      containers:
      - name: httpd
        image: httpd:2.4-alpine
```

```bash
kubectl apply -f sun.yaml
```

Every rollout creates a new ReplicaSet. The old ReplicaSets stay, scaled to zero, so that `kubectl rollout undo` can go back to them. `revisionHistoryLimit` sets how many old ReplicaSets Kubernetes keeps. The default is 10.
