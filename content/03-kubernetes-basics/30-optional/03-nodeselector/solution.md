```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{app}}
  namespace: {{ns}}
spec:
  selector:
    matchLabels:
      app: {{app}}
  template:
    metadata:
      labels:
        app: {{app}}
    spec:
      nodeSelector:
        kubernetes.io/os: linux
      containers:
      - name: {{app}}
        image: nginx:1.29-alpine
```

```bash
kubectl apply -f {{app}}.yaml
kubectl get pods -n {{ns}} -o wide
```

The scheduler places a Pod only on a node that has every label in its `nodeSelector`. The kubelet sets `kubernetes.io/os` on every node, so this Pod lands on any Linux node. With a label that no node has, the Pod would stay `Pending`.
