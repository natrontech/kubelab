Save this manifest as `{{app}}.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{app}}
  namespace: {{ns}}
spec:
  replicas: {{replicas}}
  revisionHistoryLimit: {{limit}}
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
```

```bash
kubectl apply -f {{app}}.yaml
```

Every rollout creates a new ReplicaSet. The old ReplicaSets stay, scaled to zero, so that `kubectl rollout undo` can go back to them. `revisionHistoryLimit` sets how many old ReplicaSets Kubernetes keeps. The default is 10.
