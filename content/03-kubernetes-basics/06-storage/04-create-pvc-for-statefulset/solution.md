Save this manifest as `{{sts}}.yaml`:

```yaml
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: {{sts}}
  namespace: {{ns}}
spec:
  replicas: 1
  selector:
    matchLabels:
      app: {{sts}}
  template:
    metadata:
      labels:
        app: {{sts}}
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
          storage: {{size}}Gi
```

```bash
kubectl delete statefulset {{sts}} -n {{ns}}
kubectl apply -f {{sts}}.yaml
kubectl get pvc -n {{ns}}
```

`volumeClaimTemplates` cannot change on an existing StatefulSet, so you delete it and create it again. The StatefulSet then creates the claim `data-{{sts}}-0` for the pod `{{sts}}-0`. The claim stays when the pod is deleted, so a new `{{sts}}-0` gets the same data back.
