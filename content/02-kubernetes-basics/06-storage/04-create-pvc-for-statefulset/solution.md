Save this manifest as `webservice.yaml`:

```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: webservice
  namespace: stateful-app
spec:
  replicas: 1
  selector:
    matchLabels:
      app: webservice
  template:
    metadata:
      labels:
        app: webservice
    spec:
      containers:
      - name: nginx
        image: nginx:1.29-alpine
        ports:
        - containerPort: 80
        volumeMounts:
        - name: data
          mountPath: /data
  volumeClaimTemplates:
  - metadata:
      name: data
    spec:
      storageClassName: local-path
      accessModes: ["ReadWriteOnce"]
      resources:
        requests:
          storage: 1Gi
```

```bash
kubectl delete statefulset webservice -n stateful-app
kubectl apply -f webservice.yaml
kubectl get pvc -n stateful-app
```

`volumeClaimTemplates` cannot change on an existing StatefulSet, so you delete it and create it again. The StatefulSet then creates the claim `data-webservice-0` for the pod `webservice-0`. The claim stays when the pod is deleted, so a new `webservice-0` gets the same data back.
