```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: webservice
  namespace: team-b
spec:
  selector:
    matchLabels:
      app: webservice
  template:
    metadata:
      labels:
        app: webservice
    spec:
      nodeSelector:
        kubernetes.io/os: linux
      containers:
      - name: webservice
        image: nginx:1.29-alpine
```

```bash
kubectl apply -f webservice.yaml
kubectl get pods -n team-b -o wide
```

The scheduler places a Pod only on a node that has every label in its `nodeSelector`. The kubelet sets `kubernetes.io/os` on every node, so this Pod lands on any Linux node. With a label that no node has, the Pod would stay `Pending`.
